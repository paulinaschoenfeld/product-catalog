package com.example.productcatalog.category;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/categories")
public class CategoryController {
    private final CategoryService service;
    public CategoryController(CategoryService service) { this.service = service; }

    @GetMapping
    public List<CategoryNode> tree() { return service.getTree(); }

    @GetMapping("/{id}/attributes")
    public List<EffectiveAttribute> attributes(@PathVariable Long id) { return service.getEffectiveAttributes(id); }
}
