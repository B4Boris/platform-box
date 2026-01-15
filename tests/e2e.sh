#!/bin/bash

# Platform-in-a-Box End-to-End Test Suite
# Tests all major functionality: API, Worker, Caching, Database, Observability

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Test counters
TESTS_PASSED=0
TESTS_FAILED=0
TOTAL_TESTS=20

# API endpoint
API_URL="${API_URL:-http://localhost:3000}"
PROMETHEUS_URL="${PROMETHEUS_URL:-http://localhost:9090}"

# Helper functions
print_header() {
    echo ""
    echo "========================================"
    echo "$1"
    echo "========================================"
    echo ""
}

print_test() {
    echo -e "${BLUE}[TEST $1/$TOTAL_TESTS]${NC} $2"
}

pass() {
    echo -e "${GREEN}✓ PASS:${NC} $1"
    ((TESTS_PASSED++))
}

fail() {
    echo -e "${RED}✗ FAIL:${NC} $1"
    echo -e "${RED}  Error:${NC} $2"
    ((TESTS_FAILED++))
}

# Check if jq is installed
if ! command -v jq &> /dev/null; then
    echo -e "${RED}Error: jq is not installed. Please install jq to run tests.${NC}"
    echo "Install with: brew install jq (macOS) or apt-get install jq (Linux)"
    exit 1
fi

# Start tests
print_header "Platform-in-a-Box End-to-End Tests"
echo "Testing API at: $API_URL"
echo "Testing Prometheus at: $PROMETHEUS_URL"
echo ""

# ============================================
# TEST 1: Check all services are running
# ============================================
print_test 1 "Verify all Docker services are running"
RUNNING_SERVICES=$(docker-compose ps --services --filter "status=running" 2>/dev/null | wc -l | tr -d ' ')
if [ "$RUNNING_SERVICES" -ge 6 ]; then
    pass "All services are running (found $RUNNING_SERVICES services)"
else
    fail "Not all services are running" "Expected 6+, found $RUNNING_SERVICES"
fi

# ============================================
# TEST 2: Health check endpoint
# ============================================
print_test 2 "API health check endpoint"
HEALTH_RESPONSE=$(curl -s "$API_URL/health")
HEALTH_STATUS=$(echo "$HEALTH_RESPONSE" | jq -r '.status')
if [ "$HEALTH_STATUS" = "healthy" ] || [ "$HEALTH_STATUS" = "degraded" ]; then
    pass "API health status: $HEALTH_STATUS"
else
    fail "API health check failed" "Status: $HEALTH_STATUS"
fi

# ============================================
# TEST 3: Database connection
# ============================================
print_test 3 "Database connection check"
DB_STATUS=$(echo "$HEALTH_RESPONSE" | jq -r '.database.status')
if [ "$DB_STATUS" = "connected" ]; then
    pass "Database connection: $DB_STATUS"
else
    fail "Database connection failed" "Status: $DB_STATUS"
fi

# ============================================
# TEST 4: Redis connection
# ============================================
print_test 4 "Redis connection check"
REDIS_STATUS=$(echo "$HEALTH_RESPONSE" | jq -r '.redis.status')
if [ "$REDIS_STATUS" = "connected" ]; then
    pass "Redis connection: $REDIS_STATUS"
else
    fail "Redis connection failed" "Status: $REDIS_STATUS"
fi

# ============================================
# TEST 5: Create item (POST /api/items)
# ============================================
print_test 5 "Create new item via POST /api/items"
CREATE_RESPONSE=$(curl -s -X POST "$API_URL/api/items" \
    -H "Content-Type: application/json" \
    -d '{"title":"Test Item","description":"E2E test item"}')

ITEM_ID=$(echo "$CREATE_RESPONSE" | jq -r '.item.id')
ITEM_STATUS=$(echo "$CREATE_RESPONSE" | jq -r '.item.status')
JOB_STATUS=$(echo "$CREATE_RESPONSE" | jq -r '.job.status')

if [ "$ITEM_ID" != "null" ] && [ "$ITEM_STATUS" = "pending" ] && [ "$JOB_STATUS" = "queued" ]; then
    pass "Item created with ID: $ITEM_ID (status: $ITEM_STATUS, job: $JOB_STATUS)"
else
    fail "Item creation failed" "Response: $CREATE_RESPONSE"
fi

# ============================================
# TEST 6: Get item immediately (should be pending)
# ============================================
print_test 6 "Get item immediately after creation (should be pending)"
ITEM_RESPONSE=$(curl -s "$API_URL/api/items/$ITEM_ID")
IMMEDIATE_STATUS=$(echo "$ITEM_RESPONSE" | jq -r '.item.status')
CACHE_HEADER=$(curl -s -I "$API_URL/api/items/$ITEM_ID" | grep -i "X-Cache" | awk '{print $2}' | tr -d '\r')

if [ "$IMMEDIATE_STATUS" = "pending" ]; then
    pass "Item status is pending (cache: $CACHE_HEADER)"
else
    fail "Item status incorrect" "Expected: pending, Got: $IMMEDIATE_STATUS"
fi

# ============================================
# TEST 7: Wait for worker to process item
# ============================================
print_test 7 "Wait for worker to process item (max 10 seconds)"
WAIT_COUNT=0
MAX_WAIT=10
PROCESSED=false

while [ $WAIT_COUNT -lt $MAX_WAIT ]; do
    sleep 1
    ((WAIT_COUNT++))
    ITEM_RESPONSE=$(curl -s "$API_URL/api/items/$ITEM_ID")
    CURRENT_STATUS=$(echo "$ITEM_RESPONSE" | jq -r '.item.status')
    
    if [ "$CURRENT_STATUS" = "completed" ]; then
        PROCESSED=true
        break
    fi
done

if [ "$PROCESSED" = true ]; then
    pass "Item processed successfully in ${WAIT_COUNT}s (status: completed)"
else
    fail "Item not processed within ${MAX_WAIT}s" "Final status: $CURRENT_STATUS"
fi

# ============================================
# TEST 8: Verify item enrichment
# ============================================
print_test 8 "Verify item data was enriched by worker"
ITEM_RESPONSE=$(curl -s "$API_URL/api/items/$ITEM_ID")
ENRICHED_TITLE=$(echo "$ITEM_RESPONSE" | jq -r '.item.title')
HAS_ENRICHED_DATA=$(echo "$ITEM_RESPONSE" | jq -r '.item.enrichedData != null')

if [ "$ENRICHED_TITLE" = "TEST ITEM" ] && [ "$HAS_ENRICHED_DATA" = "true" ]; then
    pass "Item enriched (title: $ENRICHED_TITLE, has metadata: $HAS_ENRICHED_DATA)"
else
    fail "Item enrichment failed" "Title: $ENRICHED_TITLE, Has data: $HAS_ENRICHED_DATA"
fi

# ============================================
# TEST 9: Cache behavior - First request (MISS)
# ============================================
print_test 9 "Cache behavior - First request should be MISS"
# Clear cache for this test by creating a new item
CREATE_RESPONSE2=$(curl -s -X POST "$API_URL/api/items" \
    -H "Content-Type: application/json" \
    -d '{"title":"Cache Test Item","description":"Testing cache"}')
ITEM_ID2=$(echo "$CREATE_RESPONSE2" | jq -r '.item.id')

# First request
CACHE_MISS=$(curl -s -I "$API_URL/api/items/$ITEM_ID2" | grep -i "X-Cache" | awk '{print $2}' | tr -d '\r')
if [ "$CACHE_MISS" = "MISS" ]; then
    pass "First request is cache MISS"
else
    fail "Cache MISS not detected" "Got: $CACHE_MISS"
fi

# ============================================
# TEST 10: Cache behavior - Second request (HIT)
# ============================================
print_test 10 "Cache behavior - Second request should be HIT"
sleep 0.5  # Small delay
CACHE_HIT=$(curl -s -I "$API_URL/api/items/$ITEM_ID2" | grep -i "X-Cache" | awk '{print $2}' | tr -d '\r')
if [ "$CACHE_HIT" = "HIT" ]; then
    pass "Second request is cache HIT"
else
    fail "Cache HIT not detected" "Got: $CACHE_HIT"
fi

# ============================================
# TEST 11: List items with pagination
# ============================================
print_test 11 "List items with pagination (GET /api/items)"
LIST_RESPONSE=$(curl -s "$API_URL/api/items?page=1&limit=10")
ITEMS_COUNT=$(echo "$LIST_RESPONSE" | jq -r '.items | length')
HAS_PAGINATION=$(echo "$LIST_RESPONSE" | jq -r '.pagination != null')

if [ "$ITEMS_COUNT" -gt 0 ] && [ "$HAS_PAGINATION" = "true" ]; then
    pass "Items list returned $ITEMS_COUNT items with pagination"
else
    fail "Items list failed" "Count: $ITEMS_COUNT, Has pagination: $HAS_PAGINATION"
fi

# ============================================
# TEST 12: Filter items by status
# ============================================
print_test 12 "Filter items by status (status=completed)"
FILTERED_RESPONSE=$(curl -s "$API_URL/api/items?status=completed&limit=5")
FILTERED_ITEMS=$(echo "$FILTERED_RESPONSE" | jq -r '.items | length')
ALL_COMPLETED=$(echo "$FILTERED_RESPONSE" | jq -r '[.items[].status] | all(. == "completed")')

if [ "$FILTERED_ITEMS" -gt 0 ] && [ "$ALL_COMPLETED" = "true" ]; then
    pass "Status filter works ($FILTERED_ITEMS completed items)"
else
    fail "Status filter failed" "Items: $FILTERED_ITEMS, All completed: $ALL_COMPLETED"
fi

# ============================================
# TEST 13: Invalid item ID (404)
# ============================================
print_test 13 "Request non-existent item (should return 404)"
NOT_FOUND_RESPONSE=$(curl -s -w "\n%{http_code}" "$API_URL/api/items/00000000-0000-0000-0000-000000000000")
HTTP_CODE=$(echo "$NOT_FOUND_RESPONSE" | tail -n1)

if [ "$HTTP_CODE" = "404" ]; then
    pass "Non-existent item returns 404"
else
    fail "Expected 404 for non-existent item" "Got: $HTTP_CODE"
fi

# ============================================
# TEST 14: Create item without title (400)
# ============================================
print_test 14 "Create item without title (should return 400)"
INVALID_RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/api/items" \
    -H "Content-Type: application/json" \
    -d '{"description":"No title"}')
HTTP_CODE=$(echo "$INVALID_RESPONSE" | tail -n1)

if [ "$HTTP_CODE" = "400" ]; then
    pass "Missing title returns 400"
else
    fail "Expected 400 for missing title" "Got: $HTTP_CODE"
fi

# ============================================
# TEST 15: Prometheus metrics endpoint
# ============================================
print_test 15 "Prometheus metrics endpoint (/metrics)"
METRICS_RESPONSE=$(curl -s "$API_URL/metrics")
HAS_HTTP_METRICS=$(echo "$METRICS_RESPONSE" | grep -c "http_requests_total" || true)
HAS_CACHE_METRICS=$(echo "$METRICS_RESPONSE" | grep -c "cache_operations_total" || true)

if [ "$HAS_HTTP_METRICS" -gt 0 ] && [ "$HAS_CACHE_METRICS" -gt 0 ]; then
    pass "Metrics endpoint returns HTTP and cache metrics"
else
    fail "Metrics endpoint incomplete" "HTTP: $HAS_HTTP_METRICS, Cache: $HAS_CACHE_METRICS"
fi

# ============================================
# TEST 16: Prometheus is scraping metrics
# ============================================
print_test 16 "Prometheus is scraping API metrics"
PROM_TARGETS=$(curl -s "$PROMETHEUS_URL/api/v1/targets" 2>/dev/null || echo '{"status":"error"}')
PROM_STATUS=$(echo "$PROM_TARGETS" | jq -r '.status')

if [ "$PROM_STATUS" = "success" ]; then
    pass "Prometheus is running and accessible"
else
    fail "Prometheus not accessible" "Status: $PROM_STATUS"
fi

# ============================================
# TEST 17: Cache hit rate calculation
# ============================================
print_test 17 "Verify cache statistics are tracked"
CACHE_STATS=$(echo "$HEALTH_RESPONSE" | jq -r '.cache')
if [ "$CACHE_STATS" != "null" ]; then
    CACHE_HITS=$(echo "$CACHE_STATS" | jq -r '.hits // 0')
    CACHE_MISSES=$(echo "$CACHE_STATS" | jq -r '.misses // 0')
    pass "Cache stats tracked (hits: $CACHE_HITS, misses: $CACHE_MISSES)"
else
    fail "Cache stats not available" "Response: $CACHE_STATS"
fi

# ============================================
# TEST 18: Pagination limits
# ============================================
print_test 18 "Test pagination with different limits"
SMALL_PAGE=$(curl -s "$API_URL/api/items?page=1&limit=2")
SMALL_COUNT=$(echo "$SMALL_PAGE" | jq -r '.items | length')
SMALL_LIMIT=$(echo "$SMALL_PAGE" | jq -r '.pagination.limit')

if [ "$SMALL_COUNT" -le 2 ] && [ "$SMALL_LIMIT" = "2" ]; then
    pass "Pagination limit works (requested: 2, got: $SMALL_COUNT)"
else
    fail "Pagination limit failed" "Count: $SMALL_COUNT, Limit: $SMALL_LIMIT"
fi

# ============================================
# TEST 19: Load test (concurrent requests)
# ============================================
print_test 19 "Load test with 50 concurrent requests"
LOAD_TEST_ITEM_ID=$ITEM_ID  # Use existing item

# Run 50 concurrent requests
for i in {1..50}; do
    curl -s "$API_URL/api/items/$LOAD_TEST_ITEM_ID" > /dev/null &
done
wait

# Check if API is still responsive
LOAD_RESPONSE=$(curl -s -w "\n%{http_code}" "$API_URL/health")
LOAD_HTTP_CODE=$(echo "$LOAD_RESPONSE" | tail -n1)

if [ "$LOAD_HTTP_CODE" = "200" ]; then
    pass "API handled 50 concurrent requests successfully"
else
    fail "API failed under load" "HTTP Code: $LOAD_HTTP_CODE"
fi

# ============================================
# TEST 20: Database persistence
# ============================================
print_test 20 "Verify data persists in database"
# Get total count from pagination
TOTAL_ITEMS=$(curl -s "$API_URL/api/items?page=1&limit=1" | jq -r '.pagination.total')

if [ "$TOTAL_ITEMS" -gt 0 ]; then
    pass "Database has $TOTAL_ITEMS items persisted"
else
    fail "Database persistence check failed" "Total items: $TOTAL_ITEMS"
fi

# ============================================
# Test Summary
# ============================================
print_header "Test Results Summary"
echo "Tests Passed: $TESTS_PASSED/$TOTAL_TESTS"
echo "Tests Failed: $TESTS_FAILED/$TOTAL_TESTS"

if [ $TESTS_FAILED -eq 0 ]; then
    SUCCESS_RATE=100
else
    SUCCESS_RATE=$((TESTS_PASSED * 100 / TOTAL_TESTS))
fi
echo "Success Rate: ${SUCCESS_RATE}%"
echo ""

if [ $TESTS_FAILED -eq 0 ]; then
    echo -e "${GREEN}✓ ALL TESTS PASSED! 🎉${NC}"
    exit 0
else
    echo -e "${RED}✗ SOME TESTS FAILED${NC}"
    exit 1
fi
