package com.example.productcatalog.attribute;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import java.util.List;

@RestController
@RequestMapping("/api/attributes")
public class AttributeController {
    private final AttributeReadRepository repository;

    public AttributeController(AttributeReadRepository repository) { this.repository = repository; }

    @GetMapping
    public List<AttributeDefinition> list(@RequestParam(required = false) AttributeType type) {
        return repository.findDefinitions(type);
    }
}
