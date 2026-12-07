package main

import (
	crand "crypto/rand"
	"encoding/json"
	"math/rand/v2"
	"net/http"
	"strconv"
	"time"

	"github.com/syumai/workers-go"
)

func writeJSON(w http.ResponseWriter, status int, v any) {
	body, err := json.Marshal(v)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.Header().Set("content-type", "application/json")
	w.WriteHeader(status)
	w.Write(body)
}

type errorBody struct {
	Error string `json:"error"`
}

func hello(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, struct {
		Message string `json:"message"`
	}{"hello world"})
}

func dice(w http.ResponseWriter, req *http.Request) {
	sides := uint64(6)
	if q := req.URL.Query(); q.Has("sides") {
		n, err := strconv.ParseUint(q.Get("sides"), 10, 32)
		if err != nil || n < 1 || n > 1_000_000 {
			writeJSON(w, http.StatusBadRequest, errorBody{"sides must be an integer in 1..=1000000"})
			return
		}
		sides = n
	}
	// Seed per request from host entropy (crypto.getRandomValues via the Go runtime).
	var seed [32]byte
	if _, err := crand.Read(seed[:]); err != nil {
		writeJSON(w, http.StatusInternalServerError, errorBody{err.Error()})
		return
	}
	rng := rand.New(rand.NewChaCha8(seed))
	writeJSON(w, http.StatusOK, struct {
		Sides uint64 `json:"sides"`
		Value uint64 `json:"value"`
	}{sides, rng.Uint64N(sides) + 1})
}

func now(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("content-type", "text/plain; charset=utf-8")
	w.Write([]byte(time.Now().UTC().Format("2006-01-02T15:04:05.000Z")))
}

func main() {
	// TinyGo 0.45 ships a forked net/http whose ServeMux predates Go 1.22
	// method patterns ("GET /hello" never matches), so register plain paths.
	mux := http.NewServeMux()
	mux.HandleFunc("/hello", hello)
	mux.HandleFunc("/dice", dice)
	mux.HandleFunc("/time", now)
	workers.Serve(mux) // unmatched paths get the mux's 404
}
