import test from "node:test";
import assert from "node:assert/strict";
import { nearestNeighborhood, safeCover, safePath, priceLabel, sortLabels } from "../lib/domain.ts";

test("nearest neighborhood uses coarse supported areas and rejects distant guesses", ()=>{
  assert.equal(nearestNeighborhood(27.714,85.312), "thamel");
  assert.equal(nearestNeighborhood(28.21,83.96), "pokhara");
  assert.equal(nearestNeighborhood(0,0), "");
});

test("OAuth redirects accept only same-origin navigation", ()=>{
  for (const attack of ["https://example.com","//example.com","/\\example.com","/\n/example.com","/a\\b"]) {
    assert.equal(safePath(attack),"/");
  }
  assert.equal(safePath("/requests?direction=incoming"),"/requests?direction=incoming");
});

test("catalog covers are limited to trusted HTTPS image origins", ()=>{
  assert.equal(safeCover("https://covers.openlibrary.org/b/id/123-M.jpg"),"https://covers.openlibrary.org/b/id/123-M.jpg");
  assert.equal(safeCover("https://images.isbndb.com/covers/21/95/9780156012195.jpg"),"https://images.isbndb.com/covers/21/95/9780156012195.jpg");
  assert.equal(safeCover("https://images.isbndb.com:8080/foo"),null);
  assert.equal(safeCover("https://books@images.isbndb.com/foo"),null);
  assert.equal(safeCover("https://covers.openlibrary.org.example.net/cover"),null);
  assert.equal(safeCover("http://covers.openlibrary.org/cover"),null);
});

test("marketplace labels use NPR and nearest-first sorting", ()=>{
  assert.equal(priceLabel(550), "NPR 550");
  assert.equal(sortLabels.nearest, "Nearest First");
});
