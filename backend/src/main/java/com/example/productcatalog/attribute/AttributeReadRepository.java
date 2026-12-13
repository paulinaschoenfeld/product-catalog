package com.example.productcatalog.attribute;

import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Map;

@Repository
public class AttributeReadRepository {
    private final NamedParameterJdbcTemplate jdbc;
    public AttributeReadRepository(NamedParameterJdbcTemplate jdbc) { this.jdbc = jdbc; }

    public List<AttributeDefinition> findDefinitions(AttributeType type) {
        return jdbc.query("select code,name,type,multi_valued,dictionary_id from attribute"
                + (type == null ? "" : " where type=:type") + " order by code",
                type == null ? Map.of() : Map.of("type", type.name()),
                (rs, row) -> new AttributeDefinition(rs.getString("code"), rs.getString("name"),
                        AttributeType.valueOf(rs.getString("type")), rs.getBoolean("multi_valued"),
                        rs.getObject("dictionary_id", Long.class)));
    }
}
