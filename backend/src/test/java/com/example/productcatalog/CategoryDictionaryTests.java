package com.example.productcatalog;

import com.example.productcatalog.category.*;
import com.example.productcatalog.dictionary.*;
import com.example.productcatalog.shared.ConflictException;
import com.example.productcatalog.shared.RestExceptionHandler;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.dao.DataIntegrityViolationException;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.*;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
class CategoryDictionaryTests {
    @Autowired JdbcTemplate jdbc;
    @Autowired CategoryService categories;
    @Autowired DictionaryService dictionaries;
    @Autowired CategoryController categoryController;
    @Autowired DictionaryController dictionaryController;
    @Autowired DictionaryValueQueries valueQueries;
    @Autowired com.example.productcatalog.attribute.AttributeController attributeController;
    @Autowired PlatformTransactionManager transactions;
    MockMvc mvc;

    @BeforeEach
    void setUp() {
        jdbc.update("delete from product_attribute");
        jdbc.update("delete from product");
        jdbc.update("delete from category_attribute");
        jdbc.update("delete from attribute");
        jdbc.update("delete from dictionary_value");
        jdbc.update("delete from dictionary");
        jdbc.update("delete from category");
        mvc = MockMvcBuilders.standaloneSetup(categoryController, dictionaryController, attributeController)
                .setControllerAdvice(new RestExceptionHandler()).build();
    }

    private Long category(String name, Long parent) {
        return jdbc.queryForObject("insert into category(name,parent_id) values (?,?) returning id", Long.class, name, parent);
    }

    private Long dictionary() {
        return jdbc.queryForObject("insert into dictionary(name) values ('Dictionary') returning id", Long.class);
    }

    private void attribute(String code, boolean multiValued) {
        jdbc.update("insert into attribute(code,name,type,multi_valued) values (?,?,'TEXT',?)", code, code, multiValued);
    }

    private void assign(Long category, String code, boolean required) {
        jdbc.update("insert into category_attribute values (?,?,?)", category, code, required);
    }

    @Test
    void globalDefinitionsAndSelectedValueReadDoNotRequireCategorySelection() throws Exception {
        Long id = dictionary();
        Long other = dictionary();
        var value = dictionaries.create(id, "Selected brand");
        attribute("text", false);
        jdbc.update("insert into attribute(code,name,type,dictionary_id) values ('brand','Brand','DICTIONARY',?)", id);
        mvc.perform(get("/api/attributes")).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2));
        mvc.perform(get("/api/attributes?type=DICTIONARY")).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].code").value("brand"))
                .andExpect(jsonPath("$[0].dictionaryId").value(id));
        mvc.perform(get("/api/attributes?type=NUMBER")).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get("/api/attributes?type=INVALID")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/dictionaries/{id}/values/{value}", id, value.id()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.value").value("Selected brand"));
        mvc.perform(get("/api/dictionaries/{id}/values/{value}", other, value.id())).andExpect(status().isNotFound());
        mvc.perform(get("/api/dictionaries/{id}/values/9223372036854775807", id)).andExpect(status().isNotFound());
    }

    @Test
    void inheritsDistinctAttributesWithRequiredAtAnyLevel() throws Exception {
        Long root = category("Root", null);
        Long middle = category("Middle", root);
        Long leaf = category("Leaf", middle);
        attribute("a", true);
        attribute("b", false);
        attribute("c", false);
        assign(root, "a", true);
        assign(middle, "a", false);
        assign(leaf, "a", false);
        assign(root, "b", false);
        assign(middle, "b", true);
        assign(leaf, "b", false);
        assign(leaf, "c", true);
        Long dictionaryId = dictionary();
        jdbc.update("insert into attribute(code,name,type,dictionary_id) values ('d','Dictionary attribute','DICTIONARY',?)", dictionaryId);
        assign(root, "d", false);
        var attributes = categories.getEffectiveAttributes(leaf);
        assertThat(attributes).extracting(EffectiveAttribute::code).containsExactly("a", "b", "c", "d");
        assertThat(attributes.subList(0, 3)).allMatch(EffectiveAttribute::required);
        assertThat(attributes.get(3).required()).isFalse();
        assertThat(attributes.get(3).dictionaryId()).isEqualTo(dictionaryId);
        assertThat(attributes.getFirst().multiValued()).isTrue();
        assertThat(attributes.getFirst().dictionaryId()).isNull();
        mvc.perform(get("/api/categories/{id}/attributes", leaf))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].code").value("a"))
                .andExpect(jsonPath("$[0].type").value("TEXT"))
                .andExpect(jsonPath("$[0].required").value(true))
                .andExpect(jsonPath("$[0].multiValued").value(true));
    }

    @Test
    void buildsOrderedTreePathAndDescendants() throws Exception {
        Long root = category("Root", null);
        Long z = category("Z", root);
        Long a = category("A", root);
        Long leaf = category("Leaf", a);
        Long other = category("Other", null);
        assertThat(categories.getTree()).extracting(CategoryNode::id).containsExactly(other, root);
        assertThat(categories.getTree().get(1).children()).extracting(CategoryNode::id).containsExactly(a, z);
        assertThat(categories.getPath(leaf)).extracting(CategoryPathElement::id).containsExactly(root, a, leaf);
        assertThat(categories.getPath(leaf)).extracting(CategoryPathElement::name).containsExactly("Root", "A", "Leaf");
        assertThat(categories.getDescendantIds(root)).containsExactly(a, z, leaf);
        assertThat(categories.getDescendantIds(leaf)).isEmpty();
        assertThat(categories.getEffectiveAttributes(leaf)).isEmpty();
        mvc.perform(get("/api/categories")).andExpect(status().isOk())
                .andExpect(jsonPath("$[1].children[0].children[0].id").value(leaf));
    }

    @Test
    void readsDeepHierarchyWithoutRecursiveServiceCalls() {
        new TransactionTemplate(transactions).executeWithoutResult(status -> {
            Long parent = null;
            for (int i = 0; i < 1100; i++) parent = category("Level " + i, parent);
            assertThat(categories.getPath(parent)).hasSize(1100);
            assertThat(categories.getTree()).hasSize(1);
        });
    }

    @Test
    void rejectsCyclesWithoutHanging() throws Exception {
        Long a = category("A", null);
        Long b = category("B", a);
        jdbc.update("update category set parent_id=? where id=?", b, a);
        assertTimeoutPreemptively(Duration.ofSeconds(5), () -> {
            assertThatThrownBy(categories::getTree).isInstanceOf(ConflictException.class);
            assertThatThrownBy(() -> categories.getPath(a)).isInstanceOf(ConflictException.class);
            assertThatThrownBy(() -> categories.getDescendantIds(a)).isInstanceOf(ConflictException.class);
            assertThatThrownBy(() -> categories.getEffectiveAttributes(a)).isInstanceOf(ConflictException.class);
        });
        mvc.perform(get("/api/categories")).andExpect(status().isConflict())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"));
    }

    @Test
    void searchesLiteralSubstringsAndPaginatesInDatabase() throws Exception {
        Long id = dictionary();
        dictionaries.create(id, "Alpha");
        dictionaries.create(id, "ALPINE");
        dictionaries.create(id, "Beta");
        dictionaries.create(id, "100%_!\\ value");
        assertThat(dictionaries.search(id, "alp", 0, 1).content()).extracting(DictionaryValueResponse::value).containsExactly("Alpha");
        var second = dictionaries.search(id, "ALP", 1, 1);
        assertThat(second.content()).extracting(DictionaryValueResponse::value).containsExactly("ALPINE");
        assertThat(second.totalElements()).isEqualTo(2);
        assertThat(second.totalPages()).isEqualTo(2);
        assertThat(dictionaries.search(id, "%_!\\", 0, 20).content()).hasSize(1);
        assertThat(dictionaries.search(id, "missing", 0, 20).content()).isEmpty();
        assertThat(dictionaries.search(id, "", 99, 20).content()).isEmpty();
        mvc.perform(get("/api/dictionaries/{id}/values", id).param("search", "ALP").param("size", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content[0].value").value("Alpha"));
    }

    @Test
    void normalizesWithDatabaseWhitespaceRulesAndPreservesCasing() {
        Long first = dictionary();
        Long second = dictionary();
        assertThat(dictionaries.create(first, " \t\nZnak\r ").value()).isEqualTo("Znak");
        assertThatThrownBy(() -> dictionaries.create(first, "\tZNAK\n")).isInstanceOf(ConflictException.class);
        assertThat(dictionaries.create(second, "znak").value()).isEqualTo("znak");
        assertThatThrownBy(() -> dictionaries.create(first, " \t\r\n")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> dictionaries.create(first, null)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void doesNotTranslateForeignKeyViolationsIntoDuplicateConflicts() {
        assertThatThrownBy(() -> valueQueries.insert(Long.MAX_VALUE, "Valid value"))
                .isInstanceOf(DataIntegrityViolationException.class)
                .isNotInstanceOf(ConflictException.class);
    }

    @Test
    void concurrentDuplicateInsertWaitsForCommitAndReturnsConflict() throws Exception {
        Long id = dictionary();
        CountDownLatch inserted = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        CountDownLatch secondStarted = new CountDownLatch(1);
        try (ExecutorService executor = Executors.newFixedThreadPool(2)) {
            Future<?> first = executor.submit(() -> new TransactionTemplate(transactions).executeWithoutResult(status -> {
                dictionaries.create(id, "Concurrent");
                inserted.countDown();
                try {
                    if (!release.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Commit timeout");
                } catch (InterruptedException exception) {
                    Thread.currentThread().interrupt();
                    throw new IllegalStateException(exception);
                }
            }));
            try {
                assertThat(inserted.await(5, TimeUnit.SECONDS)).isTrue();
                Future<?> second = executor.submit(() -> {
                    secondStarted.countDown();
                    return dictionaries.create(id, " CONCURRENT ");
                });
                assertThat(secondStarted.await(5, TimeUnit.SECONDS)).isTrue();
                assertThatThrownBy(() -> second.get(300, TimeUnit.MILLISECONDS)).isInstanceOf(TimeoutException.class);
                release.countDown();
                first.get(5, TimeUnit.SECONDS);
                assertThatThrownBy(() -> second.get(5, TimeUnit.SECONDS))
                        .isInstanceOf(ExecutionException.class).hasCauseInstanceOf(ConflictException.class);
            } finally {
                release.countDown();
            }
        }
        assertThat(dictionaries.search(id, "", 0, 20).totalElements()).isEqualTo(1);
    }

    @Test
    void exposesCreatedBadRequestNotFoundAndConflictAsProblemDetails() throws Exception {
        Long id = dictionary();
        mvc.perform(post("/api/dictionaries/{id}/values", id).contentType("application/json").content("{\"value\":\" Example \"}"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.value").value("Example"));
        mvc.perform(post("/api/dictionaries/{id}/values", id).contentType("application/json").content("{\"value\":\"example\"}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.status").value(409));
        for (String body : List.of("{\"value\":\"  \"}", "{\"value\":null}", "{}", "{")) {
            mvc.perform(post("/api/dictionaries/{id}/values", id).contentType("application/json").content(body))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.status").value(400));
        }
        for (String url : List.of("/api/categories/9223372036854775807/attributes",
                "/api/dictionaries/9223372036854775807/values")) {
            mvc.perform(get(url)).andExpect(status().isNotFound()).andExpect(jsonPath("$.status").value(404));
        }
        mvc.perform(post("/api/dictionaries/9223372036854775807/values").contentType("application/json").content("{\"value\":\"New\"}"))
                .andExpect(status().isNotFound());
        for (String query : List.of("size=101", "size=0", "page=-1", "page=abc")) {
            mvc.perform(get("/api/dictionaries/" + id + "/values?" + query)).andExpect(status().isBadRequest());
        }
    }
}
