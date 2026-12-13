package com.example.productcatalog.dictionary;

import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/dictionaries/{id}/values")
public class DictionaryController {
    @GetMapping("/{valueId}")
    public DictionaryValueResponse get(@PathVariable Long id, @PathVariable Long valueId) {
        return service.get(id, valueId);
    }
    private final DictionaryService service;
    public DictionaryController(DictionaryService service) { this.service = service; }

    @GetMapping
    public DictionaryValuePage search(@PathVariable Long id,
            @RequestParam(defaultValue = "") String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return service.search(id, search, page, size);
    }

    @PostMapping
    public ResponseEntity<DictionaryValueResponse> create(@PathVariable Long id,
            @Valid @RequestBody CreateDictionaryValueRequest request) {
        return ResponseEntity.status(201).body(service.create(id, request.value()));
    }
}
