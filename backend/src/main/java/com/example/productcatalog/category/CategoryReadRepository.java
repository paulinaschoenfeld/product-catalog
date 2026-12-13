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
    record Assignment(Long categoryId, EffectiveAttribute attribute) {}

    List<Assignment> assignments(java.util.Set<Long> categoryIds) {
        if (categoryIds.isEmpty()) return List.of();
        return jdbc.query("""
                select ca.category_id, a.code, a.name, a.type, ca.required,
                       a.multi_valued, a.dictionary_id
                from category_attribute ca join attribute a on a.code=ca.attribute_code
                where ca.category_id in (:ids) order by a.code
                """, Map.of("ids", categoryIds), (rs, row) -> new Assignment(rs.getLong("category_id"),
                new EffectiveAttribute(rs.getString("code"), rs.getString("name"), AttributeType.valueOf(rs.getString("type")),
                        rs.getBoolean("required"), rs.getBoolean("multi_valued"), rs.getObject("dictionary_id", Long.class))));
    }

    List<Row> hierarchy() {
        return jdbc.query("select id, name, parent_id from category order by name, id", Map.of(),
                (rs, row) -> new Row(rs.getLong("id"), rs.getString("name"), rs.getObject("parent_id", Long.class)));
    }

}
