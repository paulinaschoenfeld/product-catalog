package com.example.productcatalog.dictionary;

import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Map;

@Repository
public class DictionaryValueQueries {
    public java.util.Optional<DictionaryValueResponse> find(Long dictionaryId, Long valueId) {
        return jdbc.query("select id,dictionary_id,value from dictionary_value where dictionary_id=:dictionaryId and id=:valueId",
                Map.of("dictionaryId", dictionaryId, "valueId", valueId),
                (rs, row) -> new DictionaryValueResponse(rs.getLong("id"), rs.getLong("dictionary_id"), rs.getString("value")))
                .stream().findFirst();
    }
    // Use PostgreSQL's whitespace class and lower(), exactly as the V1 unique index.
    private static final String NORMALIZED = "lower(regexp_replace(value, '^[[:space:]]+|[[:space:]]+$', '', 'g'))";
    private final NamedParameterJdbcTemplate jdbc;
    public DictionaryValueQueries(NamedParameterJdbcTemplate jdbc) { this.jdbc = jdbc; }

    String trim(String value) {
        return jdbc.queryForObject("select regexp_replace(:value, '^[[:space:]]+|[[:space:]]+$', '', 'g')",
                Map.of("value", value), String.class);
    }

    public List<DictionaryValueResponse> insert(Long dictionaryId, String value) {
        // This conflict target handles only uq_dictionary_value. Other integrity errors propagate.
        return jdbc.query("insert into dictionary_value(dictionary_id, value) values (:id, :value) " +
                "on conflict (dictionary_id, (" + NORMALIZED + ")) do nothing returning id, dictionary_id, value",
                Map.of("id", dictionaryId, "value", value),
                (rs, row) -> new DictionaryValueResponse(rs.getLong("id"), rs.getLong("dictionary_id"), rs.getString("value")));
    }

    DictionaryValuePage search(Long id, String search, int page, int size) {
        String literal = search.replace("!", "!!").replace("%", "!%").replace("_", "!_");
        Map<String, Object> params = Map.of("id", id, "pattern", "%" + literal + "%",
                "limit", size, "offset", (long) page * size);
        String where = " from dictionary_value where dictionary_id = :id and lower(value) like lower(:pattern) escape '!'";
        long total = jdbc.queryForObject("select count(*)" + where, params, Long.class);
        List<DictionaryValueResponse> content = jdbc.query("select id, dictionary_id, value" + where +
                " order by lower(value), id limit :limit offset :offset", params,
                (rs, row) -> new DictionaryValueResponse(rs.getLong("id"), rs.getLong("dictionary_id"), rs.getString("value")));
        return new DictionaryValuePage(content, page, size, total, (total + size - 1) / size);
    }
}
