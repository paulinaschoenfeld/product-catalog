package com.example.productcatalog;

import com.example.productcatalog.product.*;
import com.example.productcatalog.shared.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import java.math.BigDecimal;
import java.util.*;
import java.util.concurrent.*;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
class ProductApiTests {
    @Autowired ProductService service;
    @Autowired ProductRepository products;
    @Autowired ProductController controller;
    @Autowired JdbcTemplate jdbc;
    @Autowired PlatformTransactionManager transactions;
    MockMvc mvc;
    Long root;
    Long category;
    Long other;
    Long dictionaryValue;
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
        category = category("Leaf", root);
        other = category("Other", null);
        attribute("title", "TEXT", false, null);
        attribute("authors", "TEXT", true, null);
        attribute("flag", "BOOLEAN", false, null);
        attribute("amount", "NUMBER", false, null);
        Long dictionary = jdbc.queryForObject("insert into dictionary(name) values ('Brands') returning id", Long.class);
        Long wrong = jdbc.queryForObject("insert into dictionary(name) values ('Wrong') returning id", Long.class);
        dictionaryValue = jdbc.queryForObject("insert into dictionary_value(dictionary_id,value) values (?,'Brand') returning id", Long.class, dictionary);
        wrongValue = jdbc.queryForObject("insert into dictionary_value(dictionary_id,value) values (?,'Wrong') returning id", Long.class, wrong);
        attribute("brand", "DICTIONARY", false, dictionary);
        jdbc.update("insert into category_attribute values (?,'title',true)", root);
        for (String code : List.of("authors", "flag", "amount", "brand"))
            jdbc.update("insert into category_attribute values (?,?,false)", category, code);
        jdbc.update("insert into category_attribute values (?,'title',false)", other);
        jdbc.update("insert into category_attribute values (?,'brand',true)", other);
        mvc = MockMvcBuilders.standaloneSetup(controller).setControllerAdvice(new RestExceptionHandler()).build();
    }

    Long category(String name, Long parent) {
        return jdbc.queryForObject("insert into category(name,parent_id) values (?,?) returning id", Long.class, name, parent);
    }
    void attribute(String code, String type, boolean multi, Long dictionary) {
        jdbc.update("insert into attribute(code,name,type,multi_valued,dictionary_id) values (?,?,?,?,?)", code, code, type, multi, dictionary);
    }
    ProductValueInput text(String code, String value) { return new ProductValueInput(code, value, null, null, null); }
    ProductValueInput brand(Long id) { return new ProductValueInput("brand", null, null, null, id); }
    ProductResponse create(ProductStatus status, ProductValueInput... values) {
        return service.create(new CreateProductRequest("0000000000001", "Product", category, status, List.of(values)));
    }
    UpdateProductRequest update(ProductResponse product, Long categoryId, ProductStatus status, ProductValueInput... values) {
        return new UpdateProductRequest(product.version(), "Product", categoryId, status, List.of(values));
    }

    @Test
    void createsIncompleteDraftAndReadsDetails() throws Exception {
        var product = create(ProductStatus.DRAFT);
        assertThat(product.requiredAttributes()).isEqualTo(1);
        assertThat(product.populatedRequiredAttributes()).isZero();
        assertThat(product.version()).isZero();
        assertThat(service.get(product.ean()).categoryPath()).extracting(p -> p.name()).containsExactly("Root", "Leaf");
        mvc.perform(get("/api/products/" + product.ean())).andExpect(status().isOk())
                .andExpect(jsonPath("$.ean").value("0000000000001"))
                .andExpect(jsonPath("$.version").value(0));
    }

    @Test
    void rejectsIncompleteActiveAndActivatesWhenInheritedRequiredIsPopulated() {
        assertThatThrownBy(() -> create(ProductStatus.ACTIVE)).isInstanceOf(ProductValidationException.class);
        assertThat(products.count()).isZero();
        var product = create(ProductStatus.DRAFT);
        var active = service.update(product.ean(), update(product, category, ProductStatus.ACTIVE, text("title", "Title")));
        assertThat(active.status()).isEqualTo(ProductStatus.ACTIVE);
        assertThat(active.populatedRequiredAttributes()).isEqualTo(1);
        assertThatThrownBy(() -> service.update(active.ean(), update(active, category, ProductStatus.ACTIVE)))
                .isInstanceOf(ProductValidationException.class);
        assertThat(service.get(active.ean())).isEqualTo(active);
    }

    @Test
    void acceptsFalseZeroAndMultipleValuesAndReturnsDictionaryLabel() {
        jdbc.update("update category_attribute set required=true where category_id=? and attribute_code in ('flag','amount','authors')", category);
        var product = create(ProductStatus.ACTIVE, text("title", "Title"), text("authors", "One"), text("authors", "Two"),
                new ProductValueInput("flag", null, null, false, null),
                new ProductValueInput("amount", null, BigDecimal.ZERO, null, null), brand(dictionaryValue));
        assertThat(product.requiredAttributes()).isEqualTo(4);
        assertThat(product.populatedRequiredAttributes()).isEqualTo(4);
        assertThat(product.attributes()).hasSize(6);
        assertThat(product.attributes()).anyMatch(v -> Boolean.FALSE.equals(v.booleanValue()));
        assertThat(product.attributes()).anyMatch(v -> BigDecimal.ZERO.equals(v.numberValue()));
        assertThat(product.attributes()).anyMatch(v -> "Brand".equals(v.dictionaryValueLabel()));
    }

    @Test
    void persistenceFailureAfterParentFlushRestoresEntireAggregate() {
        var original = create(ProductStatus.DRAFT, text("title", "Original"));
        // Installed only in the disposable Testcontainers database, and always removed.
        // The trigger proves the parent write and child deletion have already happened.
        jdbc.execute("""
                create function test_product_write_failure() returns trigger language plpgsql as $$
                begin
                    if new.text_value = 'trigger-failure' then
                        if not exists (select 1 from product where ean=new.product_ean
                                       and name='Changed' and version=1)
                           or exists (select 1 from product_attribute where product_ean=new.product_ean) then
                            raise exception 'Test did not reach expected parent-flush boundary';
                        end if;
                        raise exception 'Injected failure after parent flush and child deletion' using errcode='23514';
                    end if;
                    return new;
                end $$
                """);
        try {
            jdbc.execute("create trigger test_product_write_failure before insert on product_attribute for each row execute function test_product_write_failure()");
            var request = new UpdateProductRequest(original.version(), "Changed", category, ProductStatus.DRAFT,
                    List.of(text("title", "trigger-failure")));
            assertThatThrownBy(() -> service.update(original.ean(), request))
                    .hasStackTraceContaining("Injected failure after parent flush and child deletion");
            assertThat(service.get(original.ean())).isEqualTo(original);
        } finally {
            jdbc.execute("drop trigger if exists test_product_write_failure on product_attribute");
            jdbc.execute("drop function test_product_write_failure()");
        }
    }

    @Test
    void rejectsInvalidSuppliedValuesEvenForDrafts() {
        List<ProductValueInput> invalid = List.of(text("title", "  "), text("title", "\u00a0"), text("unknown", "Value"),
                new ProductValueInput("flag", "false", null, null, null), brand(wrongValue), brand(Long.MAX_VALUE),
                new ProductValueInput("title", "Text", BigDecimal.ONE, null, null),
                new ProductValueInput("title", null, null, null, null));
        for (var value : invalid)
            assertThatThrownBy(() -> create(ProductStatus.DRAFT, value)).isInstanceOf(ProductValidationException.class);
        assertThatThrownBy(() -> create(ProductStatus.DRAFT, text("title", "A"), text("title", "B")))
                .isInstanceOf(ProductValidationException.class);
        assertThat(products.count()).isZero();
    }

    @Test
    void categoryChangeUsesFullTargetStateAndNeverRestoresOmittedValues() {
        var initial = create(ProductStatus.DRAFT, text("title", "Keep"), text("authors", "Remove"));
        var changed = service.update(initial.ean(), update(initial, other, ProductStatus.DRAFT, text("title", "Keep")));
        assertThat(changed.attributes()).extracting(ProductValueResponse::attributeCode).containsExactly("title");
        var removed = service.update(changed.ean(), update(changed, other, ProductStatus.DRAFT));
        assertThat(removed.attributes()).isEmpty();
        assertThatThrownBy(() -> service.update(removed.ean(), update(removed, other, ProductStatus.DRAFT, text("authors", "Invalid"))))
                .isInstanceOf(ProductValidationException.class);
    }

    @Test
    void invalidActiveCategoryChangeRollsBackEveryFieldAndValue() {
        var active = create(ProductStatus.ACTIVE, text("title", "Title"), text("authors", "Author"));
        var invalid = new UpdateProductRequest(active.version(), "Changed", other, ProductStatus.ACTIVE, List.of(text("title", "New")));
        assertThatThrownBy(() -> service.update(active.ean(), invalid)).isInstanceOf(ProductValidationException.class);
        assertThat(service.get(active.ean())).isEqualTo(active);
        var changed = service.update(active.ean(), update(active, other, ProductStatus.ACTIVE, text("title", "Title"), brand(dictionaryValue)));
        assertThat(changed.status()).isEqualTo(ProductStatus.ACTIVE);
        assertThat(changed.attributes()).hasSize(2);
    }

    @Test
    void attributeOnlyChangeAdvancesVersionAndRejectsStaleWriteWithoutPartialChanges() throws Exception {
        var product = create(ProductStatus.DRAFT, text("title", "Before"));
        var changed = service.update(product.ean(), update(product, category, ProductStatus.DRAFT, text("title", "After")));
        assertThat(changed.version()).isEqualTo(product.version() + 1);
        assertThat(changed.updatedAt()).isAfter(product.updatedAt());
        assertThatThrownBy(() -> service.update(product.ean(), update(product, category, ProductStatus.DRAFT)))
                .isInstanceOf(ConflictException.class);
        assertThat(service.get(product.ean())).isEqualTo(changed);
        mvc.perform(put("/api/products/" + product.ean()).contentType("application/json")
                .content("{\"version\":0,\"name\":\"Stale\",\"categoryId\":" + category + ",\"status\":\"DRAFT\",\"attributes\":[]}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.status").value(409));
        mvc.perform(put("/api/products/" + product.ean()).contentType("application/json")
                .content("{\"version\":1,\"name\":\"Product\",\"categoryId\":" + category + ",\"status\":\"DRAFT\",\"attributes\":[]}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.version").value(2))
                .andExpect(jsonPath("$.attributes").isEmpty());
    }

    @Test
    void explicitDraftTransitionAllowsRemovalAndZeroRequiredAttributesAreComplete() {
        var active = create(ProductStatus.ACTIVE, text("title", "Title"));
        var draft = service.update(active.ean(), update(active, category, ProductStatus.DRAFT));
        assertThat(draft.status()).isEqualTo(ProductStatus.DRAFT);
        assertThat(draft.attributes()).isEmpty();
        Long empty = category("No required attributes", null);
        var complete = service.update(draft.ean(), update(draft, empty, ProductStatus.ACTIVE));
        assertThat(complete.requiredAttributes()).isZero();
        assertThat(complete.populatedRequiredAttributes()).isZero();
        assertThat(complete.status()).isEqualTo(ProductStatus.ACTIVE);
    }

    @Test
    void concurrentTransactionsLoadedAtSameVersionCannotBothUpdate() throws Exception {
        var original = create(ProductStatus.DRAFT, text("title", "Before"));
        CyclicBarrier loaded = new CyclicBarrier(2);
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            List<Future<Object>> futures = new ArrayList<>();
            for (String value : List.of("One", "Two")) {
                futures.add(pool.submit(() -> {
                    try {
                        return new TransactionTemplate(transactions).execute(tx -> {
                            // Hold the original managed version in both persistence contexts.
                            products.findById(original.ean()).orElseThrow();
                            try { loaded.await(5, TimeUnit.SECONDS); }
                            catch (Exception exception) { throw new IllegalStateException(exception); }
                            return service.update(original.ean(), update(original, category, ProductStatus.DRAFT, text("title", value)));
                        });
                    } catch (OptimisticLockingFailureException exception) { return exception; }
                }));
            }
            List<Object> results = new ArrayList<>();
            for (var future : futures) results.add(future.get(10, TimeUnit.SECONDS));
            assertThat(results.stream().filter(ProductResponse.class::isInstance).count()).isEqualTo(1);
            assertThat(results.stream().filter(OptimisticLockingFailureException.class::isInstance).count()).isEqualTo(1);
            ProductResponse winner = (ProductResponse) results.stream().filter(ProductResponse.class::isInstance).findFirst().orElseThrow();
            assertThat(service.get(original.ean())).isEqualTo(winner);
            assertThat(jdbc.queryForObject("select count(*) from product_attribute", Long.class)).isEqualTo(1);
        }
    }

    @Test
    void concurrentDuplicateEanIsConflictAndDoesNotSaveChildren() throws Exception {
        CountDownLatch inserted = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            Future<?> first = pool.submit(() -> new TransactionTemplate(transactions).execute(tx -> {
                var result = create(ProductStatus.DRAFT, text("title", "Winner"));
                inserted.countDown();
                try { if (!release.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Timeout"); }
                catch (InterruptedException exception) { Thread.currentThread().interrupt(); throw new IllegalStateException(exception); }
                return result;
            }));
            try {
                assertThat(inserted.await(5, TimeUnit.SECONDS)).isTrue();
                Future<?> second = pool.submit(() -> create(ProductStatus.DRAFT, text("title", "Loser")));
                assertThatThrownBy(() -> second.get(300, TimeUnit.MILLISECONDS)).isInstanceOf(TimeoutException.class);
                release.countDown();
                first.get(5, TimeUnit.SECONDS);
                assertThatThrownBy(() -> second.get(5, TimeUnit.SECONDS)).hasCauseInstanceOf(ConflictException.class);
            } finally { release.countDown(); }
        }
        assertThat(products.count()).isEqualTo(1);
        assertThat(service.get("0000000000001").attributes().getFirst().textValue()).isEqualTo("Winner");
    }

    @Test
    void apiReturnsFieldErrorsCreatedAndNotFound() throws Exception {
        String base = "\"name\":\"Product\",\"categoryId\":" + category + ",\"status\":\"DRAFT\",\"attributes\":[]";
        mvc.perform(post("/api/products").contentType("application/json").content("{\"ean\":\"000123\"," + base + "}"))
                .andExpect(status().isCreated()).andExpect(header().string("Location", "/api/products/000123"))
                .andExpect(jsonPath("$.ean").value("000123"));
        mvc.perform(post("/api/products").contentType("application/json").content("{\"ean\":\"000123\"," + base + "}"))
                .andExpect(status().isConflict());
        mvc.perform(post("/api/products").contentType("application/json").content("{\"ean\":\"invalid\"," + base + "}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors.ean").exists());
        mvc.perform(post("/api/products").contentType("application/json")
                .content("{\"ean\":\"2\",\"name\":\"Active\",\"categoryId\":" + category + ",\"status\":\"ACTIVE\",\"attributes\":[]}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors['attributes.title']").exists());
        mvc.perform(get("/api/products/missing")).andExpect(status().isNotFound());
        mvc.perform(post("/api/products").contentType("application/json")
                .content("{\"ean\":\"3\",\"name\":\"Missing\",\"categoryId\":9223372036854775807,\"status\":\"DRAFT\",\"attributes\":[]}"))
                .andExpect(status().isNotFound());
    }
}
