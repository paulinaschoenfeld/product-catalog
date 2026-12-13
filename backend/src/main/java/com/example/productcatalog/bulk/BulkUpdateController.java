package com.example.productcatalog.bulk;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/products/bulk-update")
public class BulkUpdateController {
    private final BulkUpdateService service;
    public BulkUpdateController(BulkUpdateService service) { this.service = service; }
    @PostMapping
    public BulkUpdateResponse update(@Valid @RequestBody BulkUpdateRequest request) { return service.update(request); }
}
