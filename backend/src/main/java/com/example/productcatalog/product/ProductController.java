package com.example.productcatalog.product;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.net.URI;

@RestController
@RequestMapping("/api/products")
public class ProductController {
    private final ProductService service;
    public ProductController(ProductService service) { this.service = service; }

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
