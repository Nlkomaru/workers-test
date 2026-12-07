package main

import (
	"encoding/json"
	"net/http"

	"github.com/syumai/workers-go"
)

type response struct {
	Message string `json:"message"`
}

func main() {
	workers.Serve(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		body, err := json.Marshal(response{Message: "hello world"})
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		w.Header().Set("content-type", "application/json")
		w.Write(body)
	}))
}
