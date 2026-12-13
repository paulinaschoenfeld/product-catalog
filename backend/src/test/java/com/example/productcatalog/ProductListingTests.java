package com.example.productcatalog;

import com.example.productcatalog.product.*;
import com.example.productcatalog.shared.RestExceptionHandler;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import java.util.List;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
class ProductListingTests {
    @Autowired JdbcTemplate jdbc;
    @Autowired ProductListService listing;
    @Autowired ProductController controller;
    MockMvc mvc;
    Long root;
    Long child;
    Long leaf;
    Long empty;
    Long value;
    Long wrongValue;

    @BeforeEach
    void setup() {
        jdbc.update("delete from product_attribute");
        jdbc.update("delete from product");
        jdbc.update("delete from category_attribute");
        jdbc.update("delete from attribute");
        jdbc.update("delete from dictionary_value");
        jdbc.update("delete from dictionary");
        jdbc.update("delete from category");
        root = category("Root", null);
        child = category("Child", root);
        leaf = category("Leaf", child);
        empty = category("Empty", null);
        Long dictionary = jdbc.queryForObject("insert into dictionary(name) values ('Brands') returning id", Long.class);
        Long other = jdbc.queryForObject("insert into dictionary(name) values ('Other') returning id", Long.class);
        value = jdbc.queryForObject("insert into dictionary_value(dictionary_id,value) values (?,'Brand') returning id", Long.class, dictionary);
        wrongValue = jdbc.queryForObject("insert into dictionary_value(dictionary_id,value) values (?,'Wrong') returning id", Long.class, other);
        jdbc.update("insert into attribute(code,name,type,multi_valued,dictionary_id) values ('brand','Brand','DICTIONARY',true,?)", dictionary);
        jdbc.update("insert into attribute(code,name,type,multi_valued) values ('authors','Authors','TEXT',true),('flag','Flag','BOOLEAN',false),('amount','Amount','NUMBER',false)");
        for (String code : List.of("brand", "authors", "flag", "amount"))
            jdbc.update("insert into category_attribute values (?,?,true)", root, code);
        jdbc.update("insert into category_attribute values (?,'authors',false),(?,'authors',true)", child, leaf);
        product("001", "Alpha", root, "DRAFT", "2026-01-01T00:00:00Z");
        product("002", "Beta", child, "DRAFT", "2026-01-03T00:00:00Z");
        product("003", "Gamma", leaf, "DRAFT", "2026-01-02T00:00:00Z");
        product("004", "100%_!\\ literal", empty, "ACTIVE", "2026-01-01T00:00:00Z");
        // Multi-valued dictionary rows must not duplicate product results.
        jdbc.update("insert into product_attribute(product_ean,attribute_code,dictionary_value_id) values ('003','brand',?),('003','brand',?),('001','brand',?)", value, value, value);
        jdbc.update("insert into product_attribute(product_ean,attribute_code,text_value) values ('003','authors','First'),('003','authors','Second')");
        jdbc.update("insert into product_attribute(product_ean,attribute_code,boolean_value) values ('003','flag',false)");
        jdbc.update("insert into product_attribute(product_ean,attribute_code,number_value) values ('003','amount',0)");
        mvc = MockMvcBuilders.standaloneSetup(controller).setControllerAdvice(new RestExceptionHandler()).build();
    }

    Long category(String name, Long parent) {
        return jdbc.queryForObject("insert into category(name,parent_id) values (?,?) returning id", Long.class, name, parent);
    }
    void product(String ean, String name, Long categoryId, String status, String timestamp) {
        jdbc.update("insert into product(ean,name,category_id,status,updated_at) values (?,?,?,?,cast(? as timestamptz))", ean, name, categoryId, status, timestamp);
    }
    ProductPage list(String search, Long categoryId, ProductStatus status, String code, Long valueId, String sort, String direction, int page, int size) {
        return listing.list(new ProductFilter(search, categoryId, status, code, valueId), sort, direction, page, size);
    }
    ProductPage all() { return list(null, null, null, null, null, "name", "asc", 0, 20); }

    @Test
    void defaultListingAndMetadataDoNotReturnDynamicValues() throws Exception {
        mvc.perform(get("/api/products")).andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(0)).andExpect(jsonPath("$.size").value(20))
                .andExpect(jsonPath("$.totalElements").value(4)).andExpect(jsonPath("$.totalPages").value(1))
                .andExpect(jsonPath("$.content[0].ean").value("004"))
                .andExpect(jsonPath("$.content[0].attributes").doesNotExist());
        var second = list(null, null, null, null, null, "name", "asc", 1, 2);
        assertThat(second.content()).extracting(ProductListItem::ean).containsExactly("002", "003");
        assertThat(second.totalPages()).isEqualTo(2);
    }

    @Test
    void caseInsensitiveSubstringNameOrEanSearchIsLiteral() {
        assertThat(list("lPh", null, null, null, null, "name", "asc", 0, 20).content())
                .extracting(ProductListItem::ean).containsExactly("001");
        assertThat(list("02", null, null, null, null, "name", "asc", 0, 20).content())
                .extracting(ProductListItem::ean).containsExactly("002");
        for (String search : List.of("%", "_", "!", "\\", "%_!\\"))
            assertThat(list(search, null, null, null, null, "name", "asc", 0, 20).content())
                    .extracting(ProductListItem::ean).containsExactly("004");
        assertThat(list("' or true --", null, null, null, null, "name", "asc", 0, 20).content()).isEmpty();
    }

    @Test
    void categoriesIncludeSelfAndAllDescendantsAndPathsAreRootFirst() {
        assertThat(list(null, root, null, null, null, "name", "asc", 0, 20).content())
                .extracting(ProductListItem::ean).containsExactly("001", "002", "003");
        assertThat(list(null, child, null, null, null, "name", "asc", 0, 20).content())
                .extracting(ProductListItem::ean).containsExactly("002", "003");
        var selected = list(null, leaf, null, null, null, "name", "asc", 0, 20);
        assertThat(selected.content()).hasSize(1);
        assertThat(selected.content().getFirst().categoryPath()).extracting(p -> p.name()).containsExactly("Root", "Child", "Leaf");
    }

    @Test
    void statusDictionaryAndCombinedFiltersHaveAccurateCountsWithoutDuplicates() {
        assertThat(list(null, null, ProductStatus.ACTIVE, null, null, "name", "asc", 0, 20).content())
                .extracting(ProductListItem::ean).containsExactly("004");
        var dictionary = list(null, null, null, "brand", value, "name", "asc", 0, 1);
        assertThat(dictionary.totalElements()).isEqualTo(2);
        assertThat(dictionary.totalPages()).isEqualTo(2);
        var combined = list("AM", root, ProductStatus.DRAFT, "brand", value, "name", "asc", 0, 20);
        assertThat(combined.content()).extracting(ProductListItem::ean).containsExactly("003");
        assertThat(combined.totalElements()).isEqualTo(1);
        assertThat(list("AM", root, ProductStatus.ACTIVE, "brand", value, "name", "asc", 0, 20).totalElements()).isZero();
    }

    @Test
    void sortsBothFieldsBothDirectionsWithEanAscendingForTies() {
        assertThat(all().content()).extracting(ProductListItem::ean).containsExactly("004", "001", "002", "003");
        assertThat(list(null, null, null, null, null, "name", "desc", 0, 20).content())
                .extracting(ProductListItem::ean).containsExactly("003", "002", "001", "004");
        assertThat(list(null, null, null, null, null, "updatedAt", "asc", 0, 20).content())
                .extracting(ProductListItem::ean).containsExactly("001", "004", "003", "002");
        assertThat(list(null, null, null, null, null, "updatedAt", "desc", 0, 20).content())
                .extracting(ProductListItem::ean).containsExactly("002", "003", "001", "004");
        jdbc.update("update product set name='Same', updated_at='2026-01-01T00:00:00Z'");
        for (String sort : List.of("name", "updatedAt"))
            for (String direction : List.of("asc", "desc"))
                for (int page = 0; page < 4; page++)
                    assertThat(list(null, null, null, null, null, sort, direction, page, 1).content())
                            .extracting(ProductListItem::ean).containsExactly("00" + (page + 1));
    }

    @Test
    void emptyAndBeyondLastPagePreserveMetadata() {
        var empty = list("absent", null, null, null, null, "name", "asc", 0, 20);
        assertThat(empty.content()).isEmpty();
        assertThat(empty.totalElements()).isZero();
        assertThat(empty.totalPages()).isZero();
        var beyond = list(null, null, null, null, null, "name", "asc", 100, 2);
        assertThat(beyond.content()).isEmpty();
        assertThat(beyond.totalElements()).isEqualTo(4);
        assertThat(beyond.totalPages()).isEqualTo(2);
    }

    @Test
    void completenessDeduplicatesInheritedRequiredDefinitionsAndMultiValues() {
        var rows = all().content();
        var complete = rows.stream().filter(p -> p.ean().equals("003")).findFirst().orElseThrow();
        assertThat(complete.requiredAttributes()).isEqualTo(4);
        assertThat(complete.populatedRequiredAttributes()).isEqualTo(4);
        var partial = rows.stream().filter(p -> p.ean().equals("001")).findFirst().orElseThrow();
        assertThat(partial.requiredAttributes()).isEqualTo(4);
        assertThat(partial.populatedRequiredAttributes()).isEqualTo(1);
        var none = rows.stream().filter(p -> p.ean().equals("004")).findFirst().orElseThrow();
        assertThat(none.requiredAttributes()).isZero();
        assertThat(none.populatedRequiredAttributes()).isZero();
    }

    @Test
    void invalidParametersReturnProblemDetails() throws Exception {
        for (String query : List.of("page=-1", "size=0", "size=101", "size=no", "page=2147483648",
                "sort=ean", "sort=name%20desc", "direction=invalid", "status=INVALID", "categoryId=no",
                "attributeCode=brand", "dictionaryValueId=" + value, "attributeCode=authors&dictionaryValueId=" + value,
                "attributeCode=missing&dictionaryValueId=" + value, "attributeCode=brand&dictionaryValueId=" + wrongValue,
                "attributeCode=brand&dictionaryValueId=9223372036854775807")) {
            mvc.perform(get("/api/products?" + query)).andExpect(status().isBadRequest())
                    .andExpect(content().contentTypeCompatibleWith("application/problem+json"));
        }
        mvc.perform(get("/api/products?categoryId=9223372036854775807")).andExpect(status().isNotFound());
    }
}
