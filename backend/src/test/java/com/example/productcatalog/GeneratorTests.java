package com.example.productcatalog;

import com.example.productcatalog.generator.CatalogGenerator;
import com.example.productcatalog.generator.GeneratorSettings;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import static org.assertj.core.api.Assertions.*;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
class GeneratorTests {
    @Autowired CatalogGenerator generator;
    @Autowired JdbcTemplate jdbc;
    @Autowired ApplicationContext context;

    @BeforeEach
    @AfterEach
    void cleanTestDatabase() {
        for (String table : List.of("product_attribute", "product", "category_attribute", "attribute",
                "dictionary_value", "dictionary", "category")) jdbc.update("delete from " + table);
    }

    GeneratorSettings settings(long seed) {
        return new GeneratorSettings(GeneratorSettings.Dataset.SMALL, 300, 30, 90, 100,
                seed, 73, 6, Instant.parse("2026-01-01T00:00:00Z"));
    }

    @Test
    void generatesValidDiverseDatasetAndRunsVerificationSql() throws Exception {
        var report = generator.generate(settings(42));
        assertThat(report.products()).isEqualTo(300);
        assertThat(report.categories()).isEqualTo(30);
        assertThat(report.attributes()).isEqualTo(90);
        assertThat(report.dictionaryValues()).isEqualTo(124);
        assertThat(jdbc.queryForObject("select count(*) from product_attribute", Long.class)).isEqualTo(report.productValues());
        assertThat(report.productValues() / 300.0).isBetween(17.0, 23.0);
        assertThat(jdbc.queryForObject("select count(distinct type) from attribute", Integer.class)).isEqualTo(4);
        assertThat(jdbc.queryForObject("select count(*) from product_attribute where boolean_value=false", Long.class)).isPositive();
        assertThat(jdbc.queryForObject("select count(*) from product_attribute where number_value=0", Long.class)).isPositive();
        assertThat(jdbc.queryForObject("""
                select count(*) from (select product_ean,attribute_code from product_attribute
                group by product_ean,attribute_code having count(*)>1) v
                """, Long.class)).isPositive();
        assertThat(jdbc.queryForObject("select count(*) from product where status='ACTIVE'", Long.class)).isEqualTo(200);
        String script = new ClassPathResource("generator/verify-data.sql").getContentAsString(StandardCharsets.UTF_8);
        List<List<Map<String,Object>>> results = new ArrayList<>();
        for (String statement : script.split(";")) if (!statement.isBlank()) results.add(jdbc.queryForList(statement));
        assertThat(results.getFirst()).allMatch(row -> ((Number) row.get("violations")).longValue() == 0);
        assertThat(((Number) results.get(1).getFirst().get("products")).intValue()).isEqualTo(300);
        assertThat(((Number) results.get(2).getFirst().get("maximum_depth")).intValue()).isEqualTo(6);
        assertThat(((Number) results.get(2).getFirst().get("cycles")).intValue()).isZero();
        assertThat(results.get(5).stream().filter(row -> row.get("status").equals("DRAFT"))
                .map(row -> row.get("populated")).distinct().count()).isGreaterThan(1);
        System.out.println("Measured isolated generator fixture: " + report);
    }

    @Test
    void sameSeedReproducesLogicalDataWithoutResettingIdentitySequences() {
        generator.generate(settings(123));
        List<String> first = fingerprint();
        cleanTestDatabase();
        generator.generate(settings(123));
        assertThat(fingerprint()).isEqualTo(first);
        cleanTestDatabase();
        generator.generate(settings(124));
        assertThat(fingerprint()).isNotEqualTo(first);
    }

    List<String> fingerprint() {
        return List.of(
                jdbc.queryForObject("""
                        select md5(string_agg(c.name||coalesce(p.name,''),'|' order by c.name))
                        from category c left join category p on p.id=c.parent_id
                        """, String.class),
                jdbc.queryForObject("""
                        select md5(string_agg(p.ean||p.name||c.name||p.status||p.updated_at::text,'|' order by p.ean))
                        from product p join category c on c.id=p.category_id
                        """, String.class),
                jdbc.queryForObject("""
                        select md5(string_agg(v.product_ean||v.attribute_code||coalesce(v.text_value,v.number_value::text,
                        v.boolean_value::text,d.value),'|' order by v.product_ean,v.attribute_code,v.id))
                        from product_attribute v left join dictionary_value d on d.id=v.dictionary_value_id
                        """, String.class));
    }

    @Test
    void refusesNonemptyDatabaseAndNeverStartsAutomatically() {
        assertThat(context.containsBean("catalogGeneratorRunner")).isFalse();
        jdbc.update("insert into dictionary(name) values ('User data')");
        assertThatThrownBy(() -> generator.generate(settings(42)))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("not empty");
        assertThat(jdbc.queryForObject("select name from dictionary", String.class)).isEqualTo("User data");
        assertThat(jdbc.queryForObject("select count(*) from product", Long.class)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from category", Long.class)).isZero();
    }

    @Test
    void explicitGenerateProfileRunsAgainstSeparateTestcontainerAndExits() {
        try (var generated = new org.springframework.boot.builder.SpringApplicationBuilder(
                ProductCatalogApplication.class, TestcontainersConfiguration.class)
                .profiles("generate").web(org.springframework.boot.WebApplicationType.NONE)
                .run("--generator.products=30", "--generator.categories=12", "--generator.attributes=30",
                        "--generator.dictionary-values=10", "--generator.batch-size=7")) {
            assertThat(generated.isActive()).isFalse();
        }
    }

    @Test
    void fullPresetAndInvalidConfigurationAreValidatedWithoutGeneratingFullDataset() {
        var full = new GeneratorSettings(GeneratorSettings.Dataset.FULL, null, null, null, null,
                42, 500, 6, Instant.parse("2026-01-01T00:00:00Z"));
        assertThat(full.products()).isEqualTo(200000);
        assertThat(full.categories()).isEqualTo(500);
        assertThat(full.attributes()).isEqualTo(300);
        assertThat(full.dictionaryValues()).isEqualTo(50000);
        var bound = new org.springframework.boot.context.properties.bind.Binder(
                new org.springframework.boot.context.properties.source.MapConfigurationPropertySource(
                        Map.of("generator.dataset", "full", "generator.products", "50", "generator.seed", "99")))
                .bind("generator", org.springframework.boot.context.properties.bind.Bindable.of(GeneratorSettings.class)).get();
        assertThat(bound.products()).isEqualTo(50);
        assertThat(bound.categories()).isEqualTo(500);
        assertThat(bound.seed()).isEqualTo(99);
        assertThat(bound.batchSize()).isEqualTo(500);
        assertThatThrownBy(() -> new GeneratorSettings(GeneratorSettings.Dataset.SMALL, 1, 2, 4, 10,
                42, 500, 7, Instant.now())).isInstanceOf(IllegalArgumentException.class);
    }
}
