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

@Service
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class ProductFilterResolver {
    private final CategoryService categories;
    private final AttributeRepository attributes;
    private final DictionaryValueRepository dictionaryValues;
    public ProductFilterResolver(CategoryService categories, AttributeRepository attributes, DictionaryValueRepository dictionaryValues) {
        this.categories = categories;
        this.attributes = attributes;
        this.dictionaryValues = dictionaryValues;
    }
    /** Validate and resolve selection independently of listing or bulk execution. */
    public ProductPredicate resolve(ProductFilter filter) {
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
