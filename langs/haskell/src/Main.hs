{-# LANGUAGE OverloadedStrings #-}

-- | Cloudflare Worker in Haskell (GHC wasm backend + JSFFI).
--
-- Routing, query parsing, JSON, RNG and time formatting all happen here in
-- wasm. The JS glue passes the method and URL in; the Response object is
-- built through a JSFFI import from (status, content type, body).
module Main (main) where

import Data.Aeson (Value, encode, object, (.=))
import qualified Data.ByteString.Char8 as BC
import qualified Data.ByteString.Lazy.Char8 as BLC
import qualified Data.Text as T
import qualified Data.Text.Read as TR
import Data.Time.Clock (getCurrentTime)
import Data.Time.Format (defaultTimeLocale, formatTime)
import Data.Word (Word64)
import Foreign.C.Types (CInt (..), CSize (..))
import Foreign.Marshal.Alloc (alloca)
import Foreign.Ptr (Ptr, castPtr)
import Foreign.Storable (peek)
import GHC.Wasm.Prim (JSString (..), JSVal, fromJSString, toJSString)
import Network.HTTP.Types.URI (parseQueryText)
import Network.URI (parseURI, uriPath, uriQuery)
import System.Random (mkStdGen, uniformR)

foreign import javascript unsafe
  "new Response($3, { status: $1, headers: { 'content-type': $2 } })"
  js_response :: Int -> JSString -> JSString -> IO JSVal

-- wasi-libc getentropy, backed by WASI random_get (crypto.getRandomValues).
foreign import ccall unsafe "getentropy"
  c_getentropy :: Ptr () -> CSize -> IO CInt

data Reply = Reply Int String String

json :: Int -> Value -> Reply
json status v = Reply status "application/json" (BLC.unpack (encode v))

route :: String -> String -> IO Reply
route method url = case parseURI url of
  Just uri | method == "GET" -> case uriPath uri of
    "/hello" -> pure $ json 200 (object ["message" .= ("hello world" :: T.Text)])
    "/dice" -> case parseSides (uriQuery uri) of
      Nothing -> pure $ json 400 (object ["error" .= ("sides must be an integer in 1..=1000000" :: T.Text)])
      Just sides -> do
        seed <- randomWord64
        let (value, _) = uniformR (1, sides) (mkStdGen (fromIntegral seed))
        pure $ json 200 (object ["sides" .= sides, "value" .= value])
    "/time" ->
      Reply 200 "text/plain; charset=utf-8"
        . formatTime defaultTimeLocale "%Y-%m-%dT%H:%M:%S%3QZ"
        <$> getCurrentTime
    _ -> notFound
  _ -> notFound
  where
    notFound = pure (Reply 404 "text/plain; charset=utf-8" "not found")

parseSides :: String -> Maybe Int
parseSides query = case lookup "sides" (parseQueryText (BC.pack query)) of
  Nothing -> Just 6
  Just (Just s) | Right (n, rest) <- TR.decimal s, T.null rest, n >= 1, n <= (1000000 :: Integer) ->
    Just (fromInteger n)
  _ -> Nothing

randomWord64 :: IO Word64
randomWord64 = alloca $ \p -> do
  rc <- c_getentropy (castPtr p) 8
  if rc == 0 then peek p else ioError (userError "getentropy failed")

handle :: JSString -> JSString -> IO JSVal
handle method url = do
  Reply status ctype body <- route (fromJSString method) (fromJSString url)
  js_response status (toJSString ctype) (toJSString body)

foreign export javascript "handle sync" handle :: JSString -> JSString -> IO JSVal

main :: IO ()
main = pure ()
