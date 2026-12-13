package com.example.productcatalog.product;

import com.example.productcatalog.attribute.AttributeRepository;
import com.example.productcatalog.attribute.AttributeType;
import com.example.productcatalog.category.CategoryService;
import com.example.productcatalog.dictionary.DictionaryValueRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class ProductListService {
    private final ProductListRepository repository;
    private final CategoryService categories;
    private final AttributeRepository attributes;
    private final DictionaryValueRepository dictionaryValues;

    public ProductListService(ProductListRepository repository, CategoryService categories,
                              AttributeRepository attributes, DictionaryValueRepository dictionaryValues) {
        this.repository = repository;
        this.categories = categories;
        this.attributes = attributes;
        this.dictionaryValues = dictionaryValues;
    }

    public ProductPage list(ProductFilter filter, String sort, String direction, int page, int size) {
        if (page < 0 || size < 1 || size > 100) throw new IllegalArgumentException("Page must be nonnegative and size between 1 and 100");
        if (!List.of("name", "updatedAt").contains(sort)) throw new IllegalArgumentException("Sort must be name or updatedAt");
        if (!List.of("asc", "desc").contains(direction)) throw new IllegalArgumentException("Direction must be asc or desc");
        ProductPredicate predicate = prepareFilter(filter);
        long total = repository.count(predicate);
        var rows = repository.page(predicate, sort, direction, page, size);
        if (rows.isEmpty()) return new ProductPage(List.of(), page, size, total, (total + size - 1) / size);
        var paths = categories.getPaths(rows.stream().map(ProductListRepository.Row::categoryId).collect(Collectors.toSet()));
        var completeness = repository.completeness(rows.stream().map(ProductListRepository.Row::ean).toList());
        List<ProductListItem> content = rows.stream().map(row -> {
            var complete = completeness.get(row.ean());
            return new ProductListItem(row.ean(), row.name(), row.categoryId(), paths.get(row.categoryId()),
                    row.status(), row.updatedAt(), complete.required(), complete.populated());
        }).toList();
        return new ProductPage(content, page, size, total, (total + size - 1) / size);
    }

    /** Validate and resolve selection without pagination; reusable by future bulk target capture. */
    public ProductPredicate prepareFilter(ProductFilter filter) {
        if ((filter.attributeCode() == null) != (filter.dictionaryValueId() == null))
            throw new IllegalArgumentException("attributeCode and dictionaryValueId must be supplied together");
        if (filter.attributeCode() != null) {
            var attribute = attributes.findById(filter.attributeCode())
                    .orElseThrow(() -> new IllegalArgumentException("Unknown attributeCode"));
            if (attribute.getType() != AttributeType.DICTIONARY)
                throw new IllegalArgumentException("Attribute must have DICTIONARY type");
            var value = dictionaryValues.findById(filter.dictionaryValueId())
                    .orElseThrow(() -> new IllegalArgumentException("Unknown dictionaryValueId"));
            if (!value.getDictionary().getId().equals(attribute.getDictionary().getId()))
                throw new IllegalArgumentException("Value does not belong to the attribute dictionary");
        }
        List<Long> categoryIds = new ArrayList<>();
        if (filter.categoryId() != null) {
            categoryIds.add(filter.categoryId());
            categoryIds.addAll(categories.getDescendantIds(filter.categoryId()));
        }
        return ProductPredicate.from(filter, categoryIds);
    }
}
