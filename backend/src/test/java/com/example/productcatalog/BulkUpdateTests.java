package com.example.productcatalog;

import com.example.productcatalog.bulk.*;
import com.example.productcatalog.product.*;
import com.example.productcatalog.shared.RestExceptionHandler;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import java.math.BigDecimal;
import java.util.*;
import java.util.concurrent.*;
import static com.example.productcatalog.bulk.BulkUpdateRequest.SelectionMode.*;
import static com.example.productcatalog.bulk.BulkUpdateResponse.Reason.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.times;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
class BulkUpdateTests {
    @Autowired BulkUpdateService bulk;
    @Autowired BulkUpdateController controller;
    @Autowired ProductService products;
    @Autowired ProductListService listing;
    @Autowired JdbcTemplate jdbc;
    @MockitoSpyBean BulkRepository repository;
    MockMvc mvc;
    Long leaf;
    Long empty;
    Long firstValue;
    Long secondValue;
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
        Long root = jdbc.queryForObject("insert into category(name) values ('Root') returning id", Long.class);
        leaf = jdbc.queryForObject("insert into category(name,parent_id) values ('Leaf',?) returning id", Long.class, root);
        empty = jdbc.queryForObject("insert into category(name) values ('Empty') returning id", Long.class);
        Long dictionary = jdbc.queryForObject("insert into dictionary(name) values ('Brands') returning id", Long.class);
        Long wrong = jdbc.queryForObject("insert into dictionary(name) values ('Wrong') returning id", Long.class);
        firstValue = jdbc.queryForObject("insert into dictionary_value(dictionary_id,value) values (?,'First') returning id", Long.class, dictionary);
        secondValue = jdbc.queryForObject("insert into dictionary_value(dictionary_id,value) values (?,'Second') returning id", Long.class, dictionary);
        wrongValue = jdbc.queryForObject("insert into dictionary_value(dictionary_id,value) values (?,'Wrong') returning id", Long.class, wrong);
        jdbc.update("insert into attribute(code,name,type,multi_valued,dictionary_id) values ('brand','Brand','DICTIONARY',true,?)", dictionary);
        jdbc.update("""
                insert into attribute(code,name,type,multi_valued) values
                ('title','Title','TEXT',false),('authors','Authors','TEXT',true),
                ('flag','Flag','BOOLEAN',false),('amount','Amount','NUMBER',false),('note','Note','TEXT',false)
                """);
        jdbc.update("insert into category_attribute values (?,'title',true)", root);
        for (String code : List.of("brand", "authors", "flag", "amount", "note"))
            jdbc.update("insert into category_attribute values (?,?,false)", leaf, code);
        products.create(new CreateProductRequest("001", "Active", leaf, ProductStatus.ACTIVE,
                List.of(text("title", "Original"), text("authors", "One"), text("authors", "Two"),
                        text("note", "Keep"), brand(firstValue))));
        products.create(new CreateProductRequest("002", "Draft", leaf, ProductStatus.DRAFT, List.of(text("title", "Original"))));
        products.create(new CreateProductRequest("003", "Other", empty, ProductStatus.DRAFT, List.of()));
        mvc = MockMvcBuilders.standaloneSetup(controller).setControllerAdvice(new RestExceptionHandler()).build();
    }

    ProductValueInput text(String code, String value) { return new ProductValueInput(code, value, null, null, null); }
    ProductValueInput brand(Long id) { return new ProductValueInput("brand", null, null, null, id); }
    BulkUpdateRequest explicit(String code, List<String> eans, ProductValueInput... values) {
        return new BulkUpdateRequest(EXPLICIT, eans, null, code, List.of(values));
    }
    BulkUpdateRequest filtered(String code, ProductFilter filter, ProductValueInput... values) {
        return new BulkUpdateRequest(FILTERED, null, filter, code, List.of(values));
    }
    void assertCounts(BulkUpdateResponse result, long total, long updated, long skipped, long failed) {
        assertThat(result.total()).isEqualTo(total);
        assertThat(result.updated()).isEqualTo(updated);
        assertThat(result.skipped()).isEqualTo(skipped);
        assertThat(result.failed()).isEqualTo(failed);
        assertThat(result.total()).isEqualTo(result.updated() + result.skipped() + result.failed());
        assertThat(result.problems()).allMatch(p -> p.examples().size() <= 5);
    }
    void generated(int count) {
        jdbc.update("""
                insert into product(ean,name,category_id,status,updated_at)
                select cast(n as text),'Generated '||n,?,'DRAFT','2026-01-01T00:00:00Z' from generate_series(1000,?) n
                """, leaf, 999 + count);
        jdbc.update("""
                insert into product_attribute(product_ean,attribute_code,dictionary_value_id)
                select ean,'brand',? from product where name like 'Generated %'
                """, firstValue);
        jdbc.update("""
                insert into product_attribute(product_ean,attribute_code,text_value)
                select ean,'title','Original' from product where name like 'Generated %'
                """);
    }

    @Test
    void explicitDeduplicatesAndReportsMissingAndIncompatibleProducts() {
        var before = products.get("001");
        var result = bulk.update(explicit("title", List.of("001", "001", "002", "003", "999"), text("title", "Replacement")));
        assertCounts(result, 4, 2, 2, 0);
        assertThat(result.problems()).extracting(BulkUpdateResponse.Problem::reason).containsExactly(NOT_FOUND, NOT_APPLICABLE);
        var after = products.get("001");
        assertThat(after.name()).isEqualTo(before.name());
        assertThat(after.categoryId()).isEqualTo(before.categoryId());
        assertThat(after.status()).isEqualTo(ProductStatus.ACTIVE);
        assertThat(after.populatedRequiredAttributes()).isEqualTo(after.requiredAttributes());
        assertThat(after.version()).isEqualTo(before.version() + 1);
        assertThat(after.updatedAt()).isAfter(before.updatedAt());
        assertThat(after.attributes().stream().filter(v -> !v.attributeCode().equals("title")).toList())
                .isEqualTo(before.attributes().stream().filter(v -> !v.attributeCode().equals("title")).toList());
    }

    @Test
    void filteredSelectionMatchesListingAndChangesFilterAttributeAcrossBatches() {
        generated(205);
        var filter = new ProductFilter("Generated", leaf, ProductStatus.DRAFT, "brand", firstValue);
        Set<String> listed = new HashSet<>();
        for (int page = 0; page < 3; page++)
            listing.list(filter, "updatedAt", "desc", page, 100).content().forEach(p -> listed.add(p.ean()));
        assertThat(listed).hasSize(205);
        var result = bulk.update(filtered("brand", filter, brand(secondValue)));
        assertCounts(result, 205, 205, 0, 0);
        verify(repository, times(3)).writeParents(anyList());
        assertThat(jdbc.queryForList("""
                select p.ean from product p join product_attribute v on v.product_ean=p.ean
                where v.attribute_code='brand' and v.dictionary_value_id=? and p.version=1
                """, String.class, secondValue)).containsExactlyInAnyOrderElementsOf(listed);
        assertThat(listing.list(filter, "name", "asc", 0, 20).totalElements()).isZero();
        assertThat(products.get("001").version()).isZero();
    }

    @Test
    void filteredWithoutFiltersExplicitlySelectsEntireCatalog() {
        assertCounts(bulk.update(filtered("title", null, text("title", "New"))), 3, 2, 1, 0);
    }

    @Test
    void timestampIsMonotonicEvenWhenStoredTimestampIsAheadOfDatabaseClock() {
        jdbc.update("update product set updated_at='2100-01-01T00:00:00Z' where ean='001'");
        var before = products.get("001");
        assertCounts(bulk.update(explicit("title", List.of("001"), text("title", "New"))), 1, 1, 0, 0);
        assertThat(products.get("001").updatedAt()).isEqualTo(before.updatedAt().plusNanos(1000));
    }

    @Test
    void replacesAllMultiValuesAndPreservesUnchangedAttributeRows() {
        Long untouchedId = jdbc.queryForObject("select id from product_attribute where product_ean='001' and attribute_code='note'", Long.class);
        var result = bulk.update(explicit("authors", List.of("001"), text("authors", "New author")));
        assertCounts(result, 1, 1, 0, 0);
        assertThat(products.get("001").attributes().stream().filter(v -> v.attributeCode().equals("authors")).toList())
                .extracting(ProductValueResponse::textValue).containsExactly("New author");
        assertThat(jdbc.queryForObject("select id from product_attribute where product_ean='001' and attribute_code='note'", Long.class)).isEqualTo(untouchedId);
    }

    @Test
    void requiredFalseZeroAndMultiValuedReplacementPreserveActiveCompleteness() {
        // Fill values before making the fixture definitions required.
        products.update("001", new UpdateProductRequest(0L, "Active", leaf, ProductStatus.ACTIVE,
                List.of(text("title", "Original"), text("authors", "Author"),
                        new ProductValueInput("flag", null, null, true, null),
                        new ProductValueInput("amount", null, BigDecimal.ONE, null, null))));
        jdbc.update("update category_attribute set required=true where category_id=? and attribute_code in ('flag','amount','authors')", leaf);
        assertCounts(bulk.update(explicit("flag", List.of("001"), new ProductValueInput("flag", null, null, false, null))), 1, 1, 0, 0);
        assertCounts(bulk.update(explicit("amount", List.of("001"), new ProductValueInput("amount", null, BigDecimal.ZERO, null, null))), 1, 1, 0, 0);
        assertCounts(bulk.update(explicit("authors", List.of("001"), text("authors", "One"), text("authors", "Two"))), 1, 1, 0, 0);
        assertThat(products.get("001").populatedRequiredAttributes()).isEqualTo(4);
    }

    @Test
    void invalidRequestsAndGlobalValuesDoNotWriteAnything() throws Exception {
        var before = products.get("001");
        var invalid = List.of(
                new BulkUpdateRequest(null, List.of("001"), null, "title", List.of(text("title", "New"))),
                new BulkUpdateRequest(EXPLICIT, List.of("001"), new ProductFilter(null,null,null,null,null), "title", List.of(text("title", "New"))),
                new BulkUpdateRequest(FILTERED, List.of("001"), null, "title", List.of(text("title", "New"))),
                explicit("title", List.of("001")), explicit("title", List.of(), text("title", "New")),
                explicit("title", List.of("001"), text("title", " ")),
                explicit("title", List.of("001"), text("title", "One"), text("title", "Two")),
                explicit("title", List.of("001"), new ProductValueInput("title", null, BigDecimal.ZERO, null, null)),
                explicit("brand", List.of("001"), brand(wrongValue)),
                filtered("title", new ProductFilter(null, null, null, "brand", null), text("title", "New")),
                explicit("missing", List.of("001"), text("missing", "New")),
                explicit("title", List.of("001"), text("note", "Wrong code")));
        for (var request : invalid) assertThatThrownBy(() -> bulk.update(request)).isInstanceOf(RuntimeException.class);
        assertThat(products.get("001")).isEqualTo(before);
        mvc.perform(post("/api/products/bulk-update").contentType("application/json")
                .content("{\"mode\":\"EXPLICIT\",\"eans\":[\"001\"],\"attributeCode\":\"title\",\"values\":[]}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.status").value(400));
        mvc.perform(post("/api/products/bulk-update").contentType("application/json")
                .content("{\"mode\":\"EXPLICIT\",\"eans\":[\"001\",\"003\"],\"attributeCode\":\"title\",\"values\":[{\"attributeCode\":\"title\",\"textValue\":\"New\"}]}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.updated").value(1)).andExpect(jsonPath("$.skipped").value(1));
    }

    @Test
    void perProductValidationFailureDoesNotRollbackOtherProducts() {
        // Simulate pre-existing invalid data; bulk must not knowingly perpetuate it.
        jdbc.update("delete from product_attribute where product_ean='001' and attribute_code='title'");
        assertCounts(bulk.update(explicit("note", List.of("001", "002"), text("note", "New"))), 2, 1, 0, 1);
        assertThat(products.get("001").version()).isZero();
        assertThat(products.get("002").version()).isEqualTo(1);
    }

    @Test
    void concurrentIndividualUpdateAfterBatchReadIsDetectedByConditionalParentWrite() throws Exception {
        CountDownLatch reached = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        doAnswer(invocation -> {
            reached.countDown();
            if (!release.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Timeout");
            return invocation.callRealMethod();
        }).when(repository).writeParents(anyList());
        try (ExecutorService pool = Executors.newSingleThreadExecutor()) {
            Future<BulkUpdateResponse> future = pool.submit(() -> bulk.update(explicit("title", List.of("001"), text("title", "Bulk"))));
            try {
                assertThat(reached.await(5, TimeUnit.SECONDS)).isTrue();
                var previous = products.get("001");
                var newer = products.update("001", new UpdateProductRequest(previous.version(), "Individual", leaf,
                        ProductStatus.ACTIVE, List.of(text("title", "Individual"))));
                release.countDown();
                var result = future.get(10, TimeUnit.SECONDS);
                assertCounts(result, 1, 0, 0, 1);
                assertThat(result.problems().getFirst().reason()).isEqualTo(VERSION_CONFLICT);
                assertThat(products.get("001")).isEqualTo(newer);
            } finally { release.countDown(); }
        }
    }

    @Test
    void persistenceFailureIsolatedAfterRollbackAndEarlierBatchesRemainCommitted() {
        generated(205);
        var before = products.get("1105");
        jdbc.execute("""
                create function test_bulk_write_failure() returns trigger language plpgsql as $$
                begin
                    if new.product_ean='1105' and new.text_value='Replace' then
                        if not exists (select 1 from product where ean=new.product_ean and version=1)
                           or exists (select 1 from product_attribute where product_ean=new.product_ean and attribute_code='title') then
                            raise exception 'Incorrect parent/child write order';
                        end if;
                        raise exception 'Injected bulk failure' using errcode='23514';
                    end if;
                    return new;
                end $$
                """);
        try {
            jdbc.execute("create trigger test_bulk_write_failure before insert on product_attribute for each row execute function test_bulk_write_failure()");
            var result = bulk.update(filtered("title", new ProductFilter("Generated", null, null, null, null), text("title", "Replace")));
            assertCounts(result, 205, 204, 0, 1);
            assertThat(result.problems().getFirst().reason()).isEqualTo(WRITE_ERROR);
            assertThat(result.problems().getFirst().examples()).containsExactly("1105");
            assertThat(products.get("1105")).isEqualTo(before);
            assertThat(jdbc.queryForObject("select count(*) from product where name like 'Generated %' and version=1", Long.class)).isEqualTo(204);
            assertThat(products.get("1000").version()).isEqualTo(1);
            assertThat(products.get("1204").version()).isEqualTo(1);
        } finally {
            jdbc.execute("drop trigger if exists test_bulk_write_failure on product_attribute");
            jdbc.execute("drop function test_bulk_write_failure()");
        }
    }

    @Test
    void responseAggregatesManyFailuresWithBoundedSamplesAndHandlesEmptySelection() {
        var eans = java.util.stream.IntStream.range(5000, 5200).mapToObj(Integer::toString).toList();
        var result = bulk.update(explicit("title", eans, text("title", "New")));
        assertCounts(result, 200, 0, 200, 0);
        assertThat(result.problems()).hasSize(1);
        assertThat(result.problems().getFirst().examples()).hasSize(5);
        assertCounts(bulk.update(filtered("title", new ProductFilter("No matches", null, null, null, null), text("title", "New"))), 0, 0, 0, 0);
    }
}
