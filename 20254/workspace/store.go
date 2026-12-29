package main

import (
	"fmt"
	"math/rand"
	"sort"
	"sync"
	"sync/atomic"
	"time"
)

// Simulated database layer: every query costs a fixed latency and is counted,
// so N+1 behaviour is measurable without a real database.

type Customer struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

type Item struct {
	SKU        string `json:"sku"`
	Qty        int    `json:"qty"`
	PriceCents int    `json:"price_cents"`
}

type Order struct {
	ID         string `json:"id"`
	CustomerID string `json:"customer_id"`
	Status     string `json:"status"`
}

type OrderView struct {
	ID           string `json:"id"`
	CustomerID   string `json:"customer_id"`
	CustomerName string `json:"customer_name"`
	ItemCount    int    `json:"item_count"`
	TotalCents   int    `json:"total_cents"`
	Status       string `json:"status"`
}

type Store struct {
	mu        sync.Mutex
	customers map[string]*Customer
	orders    []*Order
	items     map[string][]Item
	queries   atomic.Int64
	latency   time.Duration
	pool      chan struct{}
}

func NewStore(seed int64, poolSize int) *Store {
	rng := rand.New(rand.NewSource(seed))
	s := &Store{
		customers: make(map[string]*Customer),
		items:     make(map[string][]Item),
		latency:   3 * time.Millisecond,
		pool:      make(chan struct{}, poolSize),
	}
	for i := 1; i <= 20; i++ {
		id := fmt.Sprintf("cust-%04d", i)
		s.customers[id] = &Customer{ID: id, Name: fmt.Sprintf("Customer-%d-%02d", seed, i)}
	}
	statuses := []string{"paid", "shipped", "pending", "delivered"}
	for i := 1; i <= 60; i++ {
		oid := fmt.Sprintf("ord-%04d", i)
		s.orders = append(s.orders, &Order{
			ID:         oid,
			CustomerID: fmt.Sprintf("cust-%04d", (i-1)%20+1),
			Status:     statuses[rng.Intn(len(statuses))],
		})
		n := 1 + rng.Intn(4)
		for j := 0; j < n; j++ {
			s.items[oid] = append(s.items[oid], Item{
				SKU:        fmt.Sprintf("SKU-%d-%03d", seed, rng.Intn(200)),
				Qty:        1 + rng.Intn(3),
				PriceCents: 199 + rng.Intn(20000),
			})
		}
	}
	sort.Slice(s.orders, func(a, b int) bool { return s.orders[a].ID < s.orders[b].ID })
	return s
}

func (s *Store) PoolCapacity() int { return cap(s.pool) }
func (s *Store) PoolInUse() int    { return len(s.pool) }
func (s *Store) QueryCount() int64 { return s.queries.Load() }

// runQuery simulates one round trip through the connection pool.
func (s *Store) runQuery() {
	s.pool <- struct{}{}
	defer func() { <-s.pool }()
	s.queries.Add(1)
	time.Sleep(s.latency)
}

func (s *Store) ListOrders(page, pageSize int) ([]*Order, int) {
	s.runQuery()
	s.mu.Lock()
	defer s.mu.Unlock()
	total := len(s.orders)
	start := (page - 1) * pageSize
	if start >= total {
		return nil, total
	}
	end := start + pageSize
	if end > total {
		end = total
	}
	out := make([]*Order, 0, end-start)
	for _, o := range s.orders[start:end] {
		cp := *o
		out = append(out, &cp)
	}
	return out, total
}

func (s *Store) OrderByID(id string) (*Order, bool) {
	s.runQuery()
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, o := range s.orders {
		if o.ID == id {
			cp := *o
			return &cp, true
		}
	}
	return nil, false
}

func (s *Store) CustomerByID(id string) (*Customer, bool) {
	s.runQuery()
	s.mu.Lock()
	defer s.mu.Unlock()
	c, ok := s.customers[id]
	if !ok {
		return nil, false
	}
	cp := *c
	return &cp, true
}

func (s *Store) ItemsByOrder(orderID string) []Item {
	s.runQuery()
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]Item(nil), s.items[orderID]...)
}

// Batch variants: one query for many ids (the fix for N+1).
func (s *Store) CustomersByIDs(ids []string) map[string]*Customer {
	s.runQuery()
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make(map[string]*Customer, len(ids))
	for _, id := range ids {
		if c, ok := s.customers[id]; ok {
			cp := *c
			out[id] = &cp
		}
	}
	return out
}

func (s *Store) ItemsByOrderIDs(ids []string) map[string][]Item {
	s.runQuery()
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make(map[string][]Item, len(ids))
	for _, id := range ids {
		out[id] = append([]Item(nil), s.items[id]...)
	}
	return out
}

func (s *Store) UpdateCustomerName(id, name string) bool {
	s.runQuery()
	s.mu.Lock()
	defer s.mu.Unlock()
	c, ok := s.customers[id]
	if !ok {
		return false
	}
	c.Name = name
	return true
}

func makeView(o *Order, custName string, items []Item) OrderView {
	total, count := 0, 0
	for _, it := range items {
		total += it.Qty * it.PriceCents
		count += it.Qty
	}
	return OrderView{
		ID: o.ID, CustomerID: o.CustomerID, CustomerName: custName,
		ItemCount: count, TotalCents: total, Status: o.Status,
	}
}
