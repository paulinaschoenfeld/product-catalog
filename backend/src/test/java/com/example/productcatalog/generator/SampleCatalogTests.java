package com.example.productcatalog.generator;

import com.example.productcatalog.attribute.AttributeType;
import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import static org.assertj.core.api.Assertions.assertThat;

class SampleCatalogTests {
    @Test
    void choicesMatchDeclaredTypesAndNotesRemainText() {
        var definitions = Arrays.stream(SampleCatalog.SPECS).flatMap(Arrays::stream).toList();
        assertThat(definitions).hasSize(300);
        for (var definition : definitions) {
            assertThat(definition.choices()).as(definition.code()).isNotEmpty();
            assertThat(definition.choices()).allSatisfy(value -> assertThat(value).isNotBlank());
            if (definition.type() == AttributeType.BOOLEAN)
                assertThat(definition.choices()).as(definition.code()).containsExactlyInAnyOrder("false", "true");
            if (definition.type() == AttributeType.NUMBER)
                for (String value : definition.choices()) new BigDecimal(value);
            if (List.of("beauty_top_notes", "beauty_heart_notes", "beauty_base_notes", "books_source_notes").contains(definition.code())) {
                assertThat(definition.type()).isEqualTo(AttributeType.TEXT);
                if (definition.code().startsWith("beauty_")) assertThat(definition.multi()).isTrue();
            }
        }
    }

    @Test
    void numericExamplesRespectTheirUnits() {
        var ranges = Map.of(
                "clothing_heel_height_cm", List.of("0", "12"),
                "home_heat_resistance_c", List.of("60", "300"),
                "clothing_water_resistance_mm", List.of("1000", "30000"),
                "clothing_waist_size_cm", List.of("50", "150"),
                "clothing_inseam_cm", List.of("50", "100"),
                "sports_helmet_size_cm", List.of("45", "65"),
                "sports_light_output_lm", List.of("50", "2000"),
                "home_maximum_load_kg", List.of("10", "300"));
        for (var domain : SampleCatalog.SPECS) for (var definition : domain) {
            if (!ranges.containsKey(definition.code())) continue;
            assertThat(definition.type()).isEqualTo(AttributeType.NUMBER);
            var range = ranges.get(definition.code());
            for (String value : definition.choices())
                assertThat(new BigDecimal(value)).as(definition.code())
                        .isBetween(new BigDecimal(range.getFirst()), new BigDecimal(range.getLast()));
        }
    }
}
