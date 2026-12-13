package com.example.productcatalog.product;

import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Repository
public class ProductListRepository {
    private final NamedParameterJdbcTemplate jdbc;
    public ProductListRepository(NamedParameterJdbcTemplate jdbc) { this.jdbc = jdbc; }

    record Row(String ean, String name, Long categoryId, ProductStatus status, Instant updatedAt) {}
    record Completeness(String ean, long required, long populated) {}

    long count(ProductPredicate predicate) {
        return jdbc.queryForObject("select count(*) from product p where " + predicate.sql(), predicate.parameters(), Long.class);
    }

    List<Row> page(ProductPredicate predicate, String sort, String direction, int page, int size) {
        // Whitelisting is repeated at the SQL boundary; user strings never become SQL fragments.
        String column = switch (sort) {
            case "name" -> "p.name";
            case "updatedAt" -> "p.updated_at";
            default -> throw new IllegalArgumentException("Sort must be name or updatedAt");
        };
        String order = switch (direction) {
            case "asc" -> "asc";
            case "desc" -> "desc";
            default -> throw new IllegalArgumentException("Direction must be asc or desc");
        };
        Map<String, Object> params = new HashMap<>(predicate.parameters());
        params.put("limit", size);
        params.put("offset", (long) page * size);
        return jdbc.query("select p.ean, p.name, p.category_id, p.status, p.updated_at from product p where " +
                predicate.sql() + " order by " + column + " " + order + ", p.ean asc limit :limit offset :offset",
                params, (rs, row) -> new Row(rs.getString("ean"), rs.getString("name"), rs.getLong("category_id"),
                        ProductStatus.valueOf(rs.getString("status")), rs.getTimestamp("updated_at").toInstant()));
    }

    Map<String, Completeness> completeness(List<String> eans) {
        return jdbc.query("""
                with recursive page_products as (
                    select ean, category_id from product where ean in (:eans)
                ), ancestors(category_id, id, parent_id) as (
                    select distinct c.id, c.id, c.parent_id
                    from category c join page_products p on p.category_id = c.id
                    union
                    select a.category_id, c.id, c.parent_id
                    from ancestors a join category c on c.id = a.parent_id
                ), required as (
                    select distinct a.category_id, ca.attribute_code
                    from ancestors a join category_attribute ca on ca.category_id = a.id
                    where ca.required
                )
                select p.ean, count(r.attribute_code) as required,
                    count(r.attribute_code) filter (where exists (
                        select 1 from product_attribute v
                        where v.product_ean = p.ean and v.attribute_code = r.attribute_code
                    )) as populated
                from page_products p left join required r on r.category_id = p.category_id
                group by p.ean
                """, Map.of("eans", eans), (rs, row) -> new Completeness(
                        rs.getString("ean"), rs.getLong("required"), rs.getLong("populated")))
                .stream().collect(Collectors.toMap(Completeness::ean, Function.identity()));
    }
}
