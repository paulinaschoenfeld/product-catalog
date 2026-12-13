package com.example.productcatalog.product;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.net.URI;

@RestController
@RequestMapping("/api/products")
public class ProductController {
    private final ProductService service;
    private final ProductListService listing;
    public ProductController(ProductService service, ProductListService listing) {
        this.service = service;
        this.listing = listing;
    }

    @GetMapping
    public ProductPage list(@RequestParam(required = false) String search,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) ProductStatus status,
            @RequestParam(required = false) String attributeCode,
            @RequestParam(required = false) Long dictionaryValueId,
            @RequestParam(defaultValue = "name") String sort,
            @RequestParam(defaultValue = "asc") String direction,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return listing.list(new ProductFilter(search, categoryId, status, attributeCode, dictionaryValueId),
                sort, direction, page, size);
    }

    @PostMapping
    public ResponseEntity<ProductResponse> create(@Valid @RequestBody CreateProductRequest request) {
        ProductResponse product = service.create(request);
        return ResponseEntity.created(URI.create("/api/products/" + product.ean())).body(product);
    }

    @GetMapping("/{ean}")
    public ProductResponse get(@PathVariable String ean) { return service.get(ean); }

    @PutMapping("/{ean}")
    public ProductResponse update(@PathVariable String ean, @Valid @RequestBody UpdateProductRequest request) {
        return service.update(ean, request);
    }
}
