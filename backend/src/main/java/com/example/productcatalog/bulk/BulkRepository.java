package com.example.productcatalog.bulk;

import com.example.productcatalog.product.*;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import java.sql.Types;
import java.util.*;

@Repository
public class BulkRepository {
    private final NamedParameterJdbcTemplate jdbc;
    public BulkRepository(NamedParameterJdbcTemplate jdbc) { this.jdbc = jdbc; }

    public record Target(String ean, Long version) {}
    record State(String ean, String name, Long categoryId, ProductStatus status, long version) {}
    record StoredValue(String ean, ProductValueInput value, Long dictionaryId) {}

    public List<Target> select(ProductPredicate predicate) {
        return jdbc.query("select p.ean, p.version from product p where " + predicate.sql() + " order by p.ean",
                predicate.parameters(), (rs, row) -> new Target(rs.getString("ean"), rs.getLong("version")));
    }

    record Snapshot(Map<String, State> states, List<StoredValue> values) {}

    Snapshot snapshot(List<Target> targets) {
        Map<String, State> states = new HashMap<>();
        List<StoredValue> values = new ArrayList<>();
        jdbc.query("""
                select p.ean, p.name, p.category_id, p.status, p.version, v.attribute_code,
                       v.text_value, v.number_value, v.boolean_value, v.dictionary_value_id, d.dictionary_id
                from product p left join product_attribute v on v.product_ean=p.ean
                left join dictionary_value d on d.id=v.dictionary_value_id
                where p.ean in (:ids)
                """, Map.of("ids", targets.stream().map(Target::ean).toList()), rs -> {
            String ean = rs.getString("ean");
            states.putIfAbsent(ean, new State(ean, rs.getString("name"), rs.getLong("category_id"),
                    ProductStatus.valueOf(rs.getString("status")), rs.getLong("version")));
            if (rs.getString("attribute_code") != null) values.add(new StoredValue(ean,
                        new ProductValueInput(rs.getString("attribute_code"), rs.getString("text_value"),
                                rs.getBigDecimal("number_value"), rs.getObject("boolean_value", Boolean.class),
                                rs.getObject("dictionary_value_id", Long.class)), rs.getObject("dictionary_id", Long.class)));
        });
        return new Snapshot(states, values);
    }

    public Set<String> writeParents(List<Target> targets) {
        Map<String, Object> parameters = new HashMap<>();
        List<String> tuples = new ArrayList<>();
        for (int i = 0; i < targets.size(); i++) {
            tuples.add("(:ean" + i + ", :version" + i + ")");
            parameters.put("ean" + i, targets.get(i).ean());
            parameters.put("version" + i, targets.get(i).version());
        }
        // PostgreSQL rechecks the version predicate after waiting for a competing row lock.
        return new HashSet<>(jdbc.query("""
                update product p set version=p.version+1,
                    updated_at=greatest(clock_timestamp(), p.updated_at+interval '1 microsecond')
                from (values
                """ + String.join(",", tuples) + """
                ) as expected(ean,version)
                where p.ean=expected.ean and p.version=expected.version returning p.ean
                """, parameters, (rs, row) -> rs.getString("ean")));
    }

    void replace(Set<String> eans, String code, List<ProductValueInput> replacements) {
        jdbc.update("delete from product_attribute where product_ean in (:ids) and attribute_code=:code",
                Map.of("ids", eans, "code", code));
        List<Object[]> rows = new ArrayList<>();
        for (String ean : eans.stream().sorted().toList()) for (var value : replacements)
            rows.add(new Object[]{ean, code, value.textValue(), value.numberValue(), value.booleanValue(), value.dictionaryValueId()});
        int[] types = {Types.VARCHAR, Types.VARCHAR, Types.VARCHAR, Types.NUMERIC, Types.BOOLEAN, Types.BIGINT};
        // Bound each JDBC insert batch even for large multi-valued replacements.
        for (int start = 0; start < rows.size(); start += 500)
            jdbc.getJdbcTemplate().batchUpdate("""
                    insert into product_attribute(product_ean,attribute_code,text_value,number_value,boolean_value,dictionary_value_id)
                    values (?,?,?,?,?,?)
                    """, rows.subList(start, Math.min(start + 500, rows.size())), types);
    }
}
