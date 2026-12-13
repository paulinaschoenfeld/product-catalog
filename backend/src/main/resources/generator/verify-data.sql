-- Read-only verification. Integrity violation counts should all be zero.
with recursive ancestors(category_id,id,parent_id) as (
    select id,id,parent_id from category
    union
    select a.category_id,c.id,c.parent_id from ancestors a join category c on c.id=a.parent_id
), effective as (
    select a.category_id,ca.attribute_code,bool_or(ca.required) as required
    from ancestors a join category_attribute ca on ca.category_id=a.id
    group by a.category_id,ca.attribute_code
)
select 'non_applicable_values' as check_name,count(*) as violations
from product_attribute v join product p on p.ean=v.product_ean
where not exists(select 1 from effective e where e.category_id=p.category_id and e.attribute_code=v.attribute_code)
union all
select 'incorrect_type_or_dictionary',count(*)
from product_attribute v join attribute a on a.code=v.attribute_code
left join dictionary_value d on d.id=v.dictionary_value_id
where not (
    (a.type='TEXT' and v.text_value is not null and v.text_value ~ '[^[:space:]]')
    or (a.type='NUMBER' and v.number_value is not null)
    or (a.type='BOOLEAN' and v.boolean_value is not null)
    or (a.type='DICTIONARY' and v.dictionary_value_id is not null and d.dictionary_id=a.dictionary_id)
)
union all
select 'single_value_cardinality',count(*) from (
    select v.product_ean,v.attribute_code from product_attribute v join attribute a on a.code=v.attribute_code
    where not a.multi_valued group by v.product_ean,v.attribute_code having count(*)>1
) invalid
union all
select 'incomplete_active_products',count(*)
from product p where p.status='ACTIVE' and exists(
    select 1 from effective e where e.category_id=p.category_id and e.required
    and not exists(select 1 from product_attribute v where v.product_ean=p.ean and v.attribute_code=e.attribute_code)
)
union all
select 'duplicate_normalized_dictionary_values',count(*) from (
    select dictionary_id,lower(regexp_replace(value,'^[[:space:]]+|[[:space:]]+$','','g'))
    from dictionary_value group by 1,2 having count(*)>1
) invalid
union all
select 'invalid_initial_version_or_ean',count(*) from product where version<>0 or ean !~ '^[0-9]{13}$';

-- Counts and observed average.
select (select count(*) from product) as products,
       (select count(*) from category) as categories,
       (select count(*) from attribute) as attributes,
       (select count(*) from dictionary_value) as dictionary_values,
       (select count(*) from product_attribute) as product_values,
       (select count(*) from product_attribute)::numeric/nullif((select count(*) from product),0) as average_values;

-- Depth and cycle detection, including disconnected cycles.
with recursive paths(start_id,id,parent_id,visited,cycle) as (
    select id,id,parent_id,array[id],false from category
    union all
    select p.start_id,c.id,c.parent_id,p.visited||c.id,c.id=any(p.visited)
    from paths p join category c on c.id=p.parent_id where not p.cycle
)
select max(cardinality(visited)) filter(where parent_id is null) as maximum_depth,
       count(*) filter(where cycle) as cycles from paths;

-- Product popularity, modification dates and status mix.
select c.name,p.status,count(*) as products,min(p.updated_at),max(p.updated_at)
from product p join category c on c.id=p.category_id
group by c.id,c.name,p.status order by products desc,c.id,p.status limit 20;

-- Popular dictionary values.
select d.name,v.value,count(*) as uses from product_attribute p
join dictionary_value v on v.id=p.dictionary_value_id join dictionary d on d.id=v.dictionary_id
group by d.id,d.name,v.id,v.value order by uses desc,v.id limit 20;

-- Completeness distribution. This scans the generated set intentionally.
with recursive ancestors(category_id,id,parent_id) as (
    select id,id,parent_id from category
    union
    select a.category_id,c.id,c.parent_id from ancestors a join category c on c.id=a.parent_id
), required as (
    select distinct a.category_id,ca.attribute_code from ancestors a
    join category_attribute ca on ca.category_id=a.id where ca.required
), completeness as (
    select p.ean,p.status,count(r.attribute_code) as total,
        count(r.attribute_code) filter(where exists(
            select 1 from product_attribute v where v.product_ean=p.ean and v.attribute_code=r.attribute_code
        )) as populated
    from product p left join required r on r.category_id=p.category_id group by p.ean,p.status
)
select status,total,populated,count(*) as products from completeness
group by status,total,populated order by status,total,populated;
