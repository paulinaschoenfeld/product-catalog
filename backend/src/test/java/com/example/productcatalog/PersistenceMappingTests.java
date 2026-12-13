package com.example.productcatalog;

import com.example.productcatalog.attribute.Attribute;
import com.example.productcatalog.attribute.AttributeRepository;
import com.example.productcatalog.attribute.AttributeType;
import com.example.productcatalog.category.Category;
import com.example.productcatalog.category.CategoryAttribute;
import com.example.productcatalog.category.CategoryAttributeId;
import com.example.productcatalog.category.CategoryAttributeRepository;
import com.example.productcatalog.category.CategoryRepository;
import com.example.productcatalog.dictionary.Dictionary;
import com.example.productcatalog.dictionary.DictionaryRepository;
import com.example.productcatalog.dictionary.DictionaryValue;
import com.example.productcatalog.dictionary.DictionaryValueRepository;
import com.example.productcatalog.product.Product;
import com.example.productcatalog.product.ProductAttribute;
import com.example.productcatalog.product.ProductAttributeRepository;
import com.example.productcatalog.product.ProductRepository;
import com.example.productcatalog.product.ProductStatus;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
class PersistenceMappingTests {
    @Autowired EntityManager entityManager;
    @Autowired JdbcTemplate jdbc;
    @Autowired CategoryRepository categories;
    @Autowired AttributeRepository attributes;
    @Autowired CategoryAttributeRepository assignments;
    @Autowired DictionaryRepository dictionaries;
    @Autowired DictionaryValueRepository dictionaryValues;
    @Autowired ProductRepository products;
    @Autowired ProductAttributeRepository values;

    @Test
    void roundTripsAllMappingsAndCompositeIdentityAgainstFlywaySchema() {
        Category root = categories.save(new Category("Root", null));
        Category leaf = categories.save(new Category("Leaf", root));
        Dictionary dictionary = dictionaries.save(new Dictionary("Brands"));
        DictionaryValue brand = dictionaryValues.save(new DictionaryValue(dictionary, "Example"));
        Attribute attribute = attributes.save(new Attribute("brand", "Brand", AttributeType.DICTIONARY, false, dictionary));
        CategoryAttribute assignment = assignments.save(new CategoryAttribute(leaf, attribute, true));
        Product product = products.save(new Product("0001234567890", "Example product", leaf));
        ProductAttribute value = values.save(ProductAttribute.dictionary(product, attribute, brand));
        Instant updatedAt = product.getUpdatedAt();
        entityManager.flush();
        entityManager.clear();

        assertThat(jdbc.queryForObject(
                "select count(*) from flyway_schema_history where version = '1' and success", Long.class)).isEqualTo(1L);
        Category loadedLeaf = categories.findById(leaf.getId()).orElseThrow();
        assertThat(loadedLeaf.getName()).isEqualTo("Leaf");
        assertThat(entityManager.getEntityManagerFactory().getPersistenceUnitUtil().isLoaded(loadedLeaf, "parent")).isFalse();
        assertThat(loadedLeaf.getParent().getId()).isEqualTo(root.getId());
        assertThat(categories.findById(root.getId()).orElseThrow().getParent()).isNull();
        assertThat(dictionaries.findById(dictionary.getId()).orElseThrow().getName()).isEqualTo("Brands");
        DictionaryValue loadedBrand = dictionaryValues.findById(brand.getId()).orElseThrow();
        assertThat(loadedBrand.getValue()).isEqualTo("Example");
        assertThat(loadedBrand.getDictionary().getId()).isEqualTo(dictionary.getId());
        Attribute loadedAttribute = attributes.findById("brand").orElseThrow();
        assertThat(loadedAttribute.getName()).isEqualTo("Brand");
        assertThat(loadedAttribute.getType()).isEqualTo(AttributeType.DICTIONARY);
        assertThat(loadedAttribute.isMultiValued()).isFalse();
        assertThat(loadedAttribute.getDictionary().getId()).isEqualTo(dictionary.getId());
        CategoryAttributeId key = new CategoryAttributeId(leaf.getId(), "brand");
        assertThat(key).isEqualTo(assignment.getId()).hasSameHashCodeAs(assignment.getId());
        CategoryAttribute loadedAssignment = assignments.findById(key).orElseThrow();
        assertThat(loadedAssignment.isRequired()).isTrue();
        assertThat(loadedAssignment.getCategory().getId()).isEqualTo(leaf.getId());
        assertThat(loadedAssignment.getAttribute().getCode()).isEqualTo("brand");
        Product loadedProduct = products.findById("0001234567890").orElseThrow();
        assertThat(loadedProduct.getName()).isEqualTo("Example product");
        assertThat(loadedProduct.getCategory().getId()).isEqualTo(leaf.getId());
        assertThat(loadedProduct.getStatus()).isEqualTo(ProductStatus.DRAFT);
        assertThat(loadedProduct.getUpdatedAt()).isEqualTo(updatedAt);
        assertThat(loadedProduct.getVersion()).isZero();
        ProductAttribute loadedValue = values.findById(value.getId()).orElseThrow();
        assertThat(loadedValue.getProduct().getEan()).isEqualTo(product.getEan());
        assertThat(loadedValue.getAttribute().getCode()).isEqualTo("brand");
        assertThat(loadedValue.getDictionaryValue().getId()).isEqualTo(brand.getId());
        assertThat(loadedValue.getTextValue()).isNull();
        assertThat(loadedValue.getNumberValue()).isNull();
        assertThat(loadedValue.getBooleanValue()).isNull();
    }

    @Test
    void roundTripsMultipleTextValuesAndNumericAndBooleanTypes() {
        Category category = categories.save(new Category("Category", null));
        Product product = products.save(new Product("0000000000001", "Typed product", category));
        Attribute text = attributes.save(new Attribute("authors", "Authors", AttributeType.TEXT, true, null));
        Attribute number = attributes.save(new Attribute("weight", "Weight", AttributeType.NUMBER, false, null));
        Attribute bool = attributes.save(new Attribute("available", "Available", AttributeType.BOOLEAN, false, null));
        assignments.save(new CategoryAttribute(category, text, false));
        assignments.save(new CategoryAttribute(category, number, false));
        assignments.save(new CategoryAttribute(category, bool, false));
        Long first = values.save(ProductAttribute.text(product, text, "First author")).getId();
        Long second = values.save(ProductAttribute.text(product, text, "Second author")).getId();
        BigDecimal precise = new BigDecimal("1234567890123456789012345678901234567890.123456789");
        Long numeric = values.save(ProductAttribute.number(product, number, precise)).getId();
        Long zero = values.save(ProductAttribute.bool(product, bool, false)).getId();
        entityManager.flush();
        entityManager.clear();

        assertThat(first).isNotEqualTo(second);
        assertThat(values.findById(first).orElseThrow().getTextValue()).isEqualTo("First author");
        assertThat(values.findById(second).orElseThrow().getTextValue()).isEqualTo("Second author");
        assertThat(attributes.findById("authors").orElseThrow().isMultiValued()).isTrue();
        assertThat(attributes.findById("authors").orElseThrow().getDictionary()).isNull();
        assertThat(attributes.findById("weight").orElseThrow().getType()).isEqualTo(AttributeType.NUMBER);
        assertThat(attributes.findById("available").orElseThrow().getType()).isEqualTo(AttributeType.BOOLEAN);
        assertThat(values.findById(numeric).orElseThrow().getNumberValue()).isEqualByComparingTo(precise);
        assertThat(values.findById(zero).orElseThrow().getBooleanValue()).isFalse();
    }

    @Test
    void incrementsVersionAndTimestampWhenProductChanges() {
        Category category = categories.save(new Category("Category", null));
        Product product = products.save(new Product("0000000000002", "Before", category));
        entityManager.flush();
        Long version = product.getVersion();
        Instant timestamp = product.getUpdatedAt();
        entityManager.clear();

        products.findById(product.getEan()).orElseThrow().rename("After");
        entityManager.flush();
        entityManager.clear();
        Product reloaded = products.findById(product.getEan()).orElseThrow();
        assertThat(reloaded.getName()).isEqualTo("After");
        assertThat(reloaded.getVersion()).isEqualTo(version + 1);
        assertThat(reloaded.getUpdatedAt()).isAfter(timestamp);
    }

    @Test
    void explicitParentTouchIncrementsVersionForAttributeOnlyChangeEvenAtSameTimestamp() {
        Category category = categories.save(new Category("Category", null));
        Attribute attribute = attributes.save(new Attribute("note", "Note", AttributeType.TEXT, true, null));
        assignments.save(new CategoryAttribute(category, attribute, false));
        Product product = products.save(new Product("0000000000003", "Unchanged", category));
        entityManager.flush();
        Long version = product.getVersion();
        Instant timestamp = product.getUpdatedAt();
        entityManager.clear();

        Product managed = products.findById(product.getEan()).orElseThrow();
        Long valueId = values.save(ProductAttribute.text(managed, attributes.findById("note").orElseThrow(), "New note")).getId();
        managed.markUpdated(timestamp);
        entityManager.flush();
        entityManager.clear();

        Product reloaded = products.findById(product.getEan()).orElseThrow();
        assertThat(reloaded.getVersion()).isEqualTo(version + 1);
        assertThat(reloaded.getUpdatedAt()).isAfter(timestamp);
        assertThat(reloaded.getName()).isEqualTo("Unchanged");
        assertThat(values.findById(valueId).orElseThrow().getTextValue()).isEqualTo("New note");
    }
}
