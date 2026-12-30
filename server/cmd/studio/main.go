package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"
)

func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}

func run() error {
	webDir, addr := os.Getenv("STUDIO_WEB_DIR"), os.Getenv("STUDIO_ADDR")
	if webDir == "" {
		webDir = "../web/dist"
	}
	if addr == "" {
		addr = "127.0.0.1:8080"
	}
	root, err := os.OpenRoot(webDir)
	if err != nil {
		return fmt.Errorf("open web build at %q (run npm run build in web): %w", webDir, err)
	}
	defer root.Close()
	if index, err := root.Stat("index.html"); err != nil || !index.Mode().IsRegular() {
		return fmt.Errorf("web build at %q has no regular index.html (run npm run build in web)", webDir)
	}

	yt, err := newYouTube(os.Getenv("STUDIO_CACHE_DIR"), os.Getenv("STUDIO_YTDLP"))
	if err != nil {
		return fmt.Errorf("open video cache: %w", err)
	}

	server := &http.Server{
		Addr:              addr,
		Handler:           studioHandler(root, yt),
		ReadHeaderTimeout: 5 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	serveErr := make(chan error, 1)
	go func() { serveErr <- server.ListenAndServe() }()
	log.Printf("serving %s on %s", webDir, addr)
	select {
	case err := <-serveErr:
		return err
	case <-ctx.Done():
		shutdown, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if err := server.Shutdown(shutdown); err != nil {
			return err
		}
		if err := <-serveErr; !errors.Is(err, http.ErrServerClosed) {
			return err
		}
		return nil
	}
}
