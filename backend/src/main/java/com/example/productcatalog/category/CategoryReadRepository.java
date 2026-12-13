package com.example.productcatalog.category;

import com.example.productcatalog.attribute.AttributeType;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Map;

@Repository
public class CategoryReadRepository {
    private final NamedParameterJdbcTemplate jdbc;
    public CategoryReadRepository(NamedParameterJdbcTemplate jdbc) { this.jdbc = jdbc; }

    record Row(Long id, String name, Long parentId) {}

    List<Row> hierarchy() {
        return jdbc.query("select id, name, parent_id from category order by name, id", Map.of(),
                (rs, row) -> new Row(rs.getLong("id"), rs.getString("name"), rs.getObject("parent_id", Long.class)));
    }

    List<EffectiveAttribute> effectiveAttributes(List<Long> ancestors) {
        return jdbc.query("""
                select a.code, a.name, a.type, bool_or(ca.required) as required,
                       a.multi_valued, a.dictionary_id
                from category_attribute ca join attribute a on a.code = ca.attribute_code
                where ca.category_id in (:ids)
                group by a.code, a.name, a.type, a.multi_valued, a.dictionary_id
                order by a.code
                """, Map.of("ids", ancestors), (rs, row) -> new EffectiveAttribute(
                rs.getString("code"), rs.getString("name"), AttributeType.valueOf(rs.getString("type")),
                rs.getBoolean("required"), rs.getBoolean("multi_valued"), rs.getObject("dictionary_id", Long.class)));
    }
}
