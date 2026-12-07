{-# LANGUAGE OverloadedStrings #-}

-- | Cloudflare Worker in Haskell: a WAI 'Application' served on Workers by
-- workers-hs ('Network.Wai.Handler.Cloudflare'), compiled with GHC's wasm backend.
module Main (main) where

import Data.Aeson (ToJSON, encode, object, (.=))
import Data.Bits (shiftL, (.|.))
import qualified Data.ByteString as BS
import qualified Data.ByteString.Lazy as BL
import qualified Data.Text as T
import qualified Data.Text.Encoding as TE
import qualified Data.Text.Read as TR
import Data.Time.Clock (getCurrentTime)
import Data.Time.Format (defaultTimeLocale, formatTime)
import Network.HTTP.Types
import Network.Wai
import Network.Wai.Handler.Cloudflare (runCloudflare)
import System.Entropy (getEntropy)
import System.Random (mkStdGen, uniformR)

-- The workers-hs runtime calls this once per isolate.
foreign export javascript "workerMain" main :: IO ()

main :: IO ()
main = runCloudflare app

app :: Application
app req respond
  | requestMethod req /= methodGet = respond notFound
  | otherwise = case pathInfo req of
      ["hello"] -> respond $ json status200 (object ["message" .= ("hello world" :: T.Text)])
      ["dice"] -> case parseSides (queryToQueryText (queryString req)) of
        Nothing ->
          respond $ json status400 (object ["error" .= ("sides must be an integer in 1..=1000000" :: T.Text)])
        Just sides -> do
          seed <- BS.foldl' (\acc w -> acc `shiftL` 8 .|. fromIntegral w) 0 <$> getEntropy 8
          let (value, _) = uniformR (1, sides) (mkStdGen seed)
          respond $ json status200 (object ["sides" .= sides, "value" .= (value :: Int)])
      ["time"] -> do
        now <- getCurrentTime
        let body = formatTime defaultTimeLocale "%Y-%m-%dT%H:%M:%S%3QZ" now
        respond $ responseLBS status200 [(hContentType, "text/plain; charset=utf-8")] (BL.fromStrict (TE.encodeUtf8 (T.pack body)))
      _ -> respond notFound

json :: (ToJSON a) => Status -> a -> Response
json st = responseLBS st [(hContentType, "application/json")] . encode

notFound :: Response
notFound = responseLBS status404 [(hContentType, "text/plain; charset=utf-8")] "not found"

-- | @sides@ defaults to 6 and must be a decimal integer in 1..=1000000.
parseSides :: QueryText -> Maybe Int
parseSides q = case lookup "sides" q of
  Nothing -> Just 6
  Just (Just s)
    | Right (n, rest) <- TR.decimal s
    , T.null rest
    , n >= 1
    , n <= (1000000 :: Integer) ->
        Just (fromInteger n)
  _ -> Nothing
