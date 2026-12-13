package com.example.productcatalog.product;

import com.example.productcatalog.attribute.Attribute;
import com.example.productcatalog.category.Category;
import com.example.productcatalog.category.CategoryService;
import com.example.productcatalog.category.EffectiveAttribute;
import com.example.productcatalog.dictionary.DictionaryValue;
import com.example.productcatalog.shared.*;
import jakarta.persistence.EntityManager;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;
import java.util.*;

@Service
public class ProductService {
    private final ProductRepository products;
    private final ProductAttributeRepository values;
    private final ProductValidator validator;
    private final CategoryService categories;
    private final EntityManager entityManager;

    public ProductService(ProductRepository products, ProductAttributeRepository values, ProductValidator validator,
                          CategoryService categories, EntityManager entityManager) {
        this.products = products;
        this.values = values;
        this.validator = validator;
        this.categories = categories;
        this.entityManager = entityManager;
    }

    @Transactional
    public ProductResponse create(CreateProductRequest request) {
        if (request.ean() == null || !request.ean().matches("[0-9]{1,13}"))
            throw new ProductValidationException(Map.of("ean", "EAN must contain 1 to 13 digits"));
        var definitions = validator.validate(request.name(), request.categoryId(), request.status(), request.attributes());
        if (products.existsById(request.ean())) throw new ConflictException("EAN already exists");
        Product product = new Product(request.ean(), request.name(), entityManager.getReference(Category.class, request.categoryId()));
        product.revise(request.name(), product.getCategory(), request.status());
        try {
            products.saveAndFlush(product);
        } catch (DataIntegrityViolationException exception) {
            for (Throwable cause = exception; cause != null; cause = cause.getCause()) {
                if (cause instanceof ConstraintViolationException violation && "pk_product".equals(violation.getConstraintName()))
                    throw new ConflictException("EAN already exists");
            }
            throw exception;
        }
        insertValues(product, request.attributes());
        products.flush();
        return response(product, definitions);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public ProductResponse get(String ean) {
        Product product = require(ean);
        return response(product, categories.getEffectiveAttributes(product.getCategory().getId()));
    }

    @Transactional
    public ProductResponse update(String ean, UpdateProductRequest request) {
        Product product = require(ean);
        if (request.version() == null || request.version() < 0)
            throw new ProductValidationException(Map.of("version", "Nonnegative expected version is required"));
        if (!request.version().equals(product.getVersion())) throw new ConflictException("Product version is stale");
        var definitions = validator.validate(request.name(), request.categoryId(), request.status(), request.attributes());
        product.revise(request.name(), entityManager.getReference(Category.class, request.categoryId()), request.status());
        // Acquire the version-checked parent write before touching children.
        // A competing writer fails here; all later operations share this transaction.
        products.flush();
        values.deleteValues(ean);
        insertValues(product, request.attributes());
        products.flush();
        return response(product, definitions);
    }

    private Product require(String ean) {
        return products.findById(ean).orElseThrow(() -> new ResourceNotFoundException("Product " + ean + " does not exist"));
    }

    private void insertValues(Product product, List<ProductValueInput> inputs) {
        for (var input : inputs) {
            Attribute attribute = entityManager.getReference(Attribute.class, input.attributeCode());
            ProductAttribute value;
            if (input.textValue() != null) value = ProductAttribute.text(product, attribute, input.textValue());
            else if (input.numberValue() != null) value = ProductAttribute.number(product, attribute, input.numberValue());
            else if (input.booleanValue() != null) value = ProductAttribute.bool(product, attribute, input.booleanValue());
            else value = ProductAttribute.dictionary(product, attribute, entityManager.getReference(DictionaryValue.class, input.dictionaryValueId()));
            entityManager.persist(value);
        }
    }

    private ProductResponse response(Product product, List<EffectiveAttribute> definitions) {
        List<ProductValueResponse> attributes = values.findDetailsByProductEan(product.getEan()).stream()
                .map(v -> new ProductValueResponse(v.getAttribute().getCode(), v.getTextValue(), v.getNumberValue(),
                        v.getBooleanValue(), v.getDictionaryValue() == null ? null : v.getDictionaryValue().getId(),
                        v.getDictionaryValue() == null ? null : v.getDictionaryValue().getValue())).toList();
        Set<String> populated = new HashSet<>();
        attributes.forEach(v -> populated.add(v.attributeCode()));
        long required = definitions.stream().filter(EffectiveAttribute::required).count();
        long complete = definitions.stream().filter(EffectiveAttribute::required).filter(a -> populated.contains(a.code())).count();
        return new ProductResponse(product.getEan(), product.getName(), product.getCategory().getId(), product.getStatus(),
                product.getUpdatedAt(), product.getVersion(), categories.getPath(product.getCategory().getId()), attributes, required, complete);
    }
}
