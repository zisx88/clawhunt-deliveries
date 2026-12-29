// Order list microservice - REFERENCE SOLUTION.
// Fixes: batch loading (3 queries per page regardless of page size),
// TTL result cache invalidated on customer rename, sized connection pool.
package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"strconv"
	"sync"
	"time"
)

var store *Store
var apiKey string

// --- list cache -----------------------------------------------------------
type cacheEntry struct {
	views   []OrderView
	total   int
	expires time.Time
}

var (
	cacheMu sync.Mutex
	cache   = map[string]cacheEntry{}
)

func cacheGet(key string) ([]OrderView, int, bool) {
	cacheMu.Lock()
	defer cacheMu.Unlock()
	e, ok := cache[key]
	if !ok || time.Now().After(e.expires) {
		return nil, 0, false
	}
	return e.views, e.total, true
}

func cachePut(key string, views []OrderView, total int) {
	cacheMu.Lock()
	defer cacheMu.Unlock()
	cache[key] = cacheEntry{views: views, total: total, expires: time.Now().Add(30 * time.Second)}
}

func cacheInvalidateAll() {
	cacheMu.Lock()
	defer cacheMu.Unlock()
	cache = map[string]cacheEntry{}
}

// --- http helpers ---------------------------------------------------------
func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func auth(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-API-Key") != apiKey {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
			return
		}
		next(w, r)
	}
}

func parsePage(r *http.Request) (int, int, bool) {
	page, err1 := strconv.Atoi(r.URL.Query().Get("page"))
	size, err2 := strconv.Atoi(r.URL.Query().Get("page_size"))
	if r.URL.Query().Get("page") == "" {
		page, err1 = 1, nil
	}
	if r.URL.Query().Get("page_size") == "" {
		size, err2 = 20, nil
	}
	if err1 != nil || err2 != nil || page < 1 || size < 1 || size > 50 {
		return 0, 0, false
	}
	return page, size, true
}

func health(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, 200, map[string]any{
		"status": "ok", "pool_capacity": store.PoolCapacity(), "pool_in_use": store.PoolInUse(),
	})
}

// listOrders: 1 page query + 1 batch customer query + 1 batch items query,
// served from cache on repeat requests until a write invalidates it.
func listOrders(w http.ResponseWriter, r *http.Request) {
	page, size, ok := parsePage(r)
	if !ok {
		writeJSON(w, 400, map[string]string{"error": "invalid pagination"})
		return
	}
	key := fmt.Sprintf("page=%d&size=%d", page, size)
	if views, total, hit := cacheGet(key); hit {
		writeJSON(w, 200, map[string]any{
			"orders": views, "page": page, "page_size": size, "total": total,
			"meta": map[string]any{"db_queries": 0, "cache": "hit"},
		})
		return
	}
	before := store.QueryCount()
	orders, total := store.ListOrders(page, size)
	custIDs := make([]string, 0, len(orders))
	orderIDs := make([]string, 0, len(orders))
	seen := map[string]bool{}
	for _, o := range orders {
		orderIDs = append(orderIDs, o.ID)
		if !seen[o.CustomerID] {
			seen[o.CustomerID] = true
			custIDs = append(custIDs, o.CustomerID)
		}
	}
	customers := store.CustomersByIDs(custIDs) // one batch query, not N
	itemsByOrder := store.ItemsByOrderIDs(orderIDs)
	views := make([]OrderView, 0, len(orders))
	for _, o := range orders {
		name := ""
		if c := customers[o.CustomerID]; c != nil {
			name = c.Name
		}
		views = append(views, makeView(o, name, itemsByOrder[o.ID]))
	}
	cachePut(key, views, total)
	writeJSON(w, 200, map[string]any{
		"orders": views, "page": page, "page_size": size, "total": total,
		"meta": map[string]any{"db_queries": store.QueryCount() - before, "cache": "miss"},
	})
}

func orderDetail(w http.ResponseWriter, r *http.Request) {
	o, ok := store.OrderByID(r.PathValue("id"))
	if !ok {
		writeJSON(w, 404, map[string]string{"error": "order not found"})
		return
	}
	cust, _ := store.CustomerByID(o.CustomerID)
	items := store.ItemsByOrder(o.ID)
	name := ""
	if cust != nil {
		name = cust.Name
	}
	writeJSON(w, 200, makeView(o, name, items))
}

func renameCustomer(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Name string `json:"name"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Name == "" {
		writeJSON(w, 400, map[string]string{"error": "name required"})
		return
	}
	if !store.UpdateCustomerName(r.PathValue("id"), body.Name) {
		writeJSON(w, 404, map[string]string{"error": "customer not found"})
		return
	}
	cacheInvalidateAll() // write invalidates cached lists: no stale reads
	writeJSON(w, 200, map[string]string{"id": r.PathValue("id"), "name": body.Name})
}

func main() {
	seed, _ := strconv.ParseInt(os.Getenv("SEED"), 10, 64)
	if os.Getenv("SEED") == "" {
		seed = 42
	}
	apiKey = os.Getenv("API_KEY")
	if apiKey == "" {
		apiKey = "demo-key"
	}
	poolSize := 16
	if v, err := strconv.Atoi(os.Getenv("POOL_SIZE")); err == nil && v > 0 {
		poolSize = v
	}
	store = NewStore(seed, poolSize)
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", auth(health))
	mux.HandleFunc("GET /orders", auth(listOrders))
	mux.HandleFunc("GET /orders/{id}", auth(orderDetail))
	mux.HandleFunc("PATCH /customers/{id}", auth(renameCustomer))
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	log.Printf("listening on :%s seed=%d pool=%d", port, seed, poolSize)
	log.Fatal(http.ListenAndServe(":"+port, mux))
}
