package com.example.productcatalog.generator;

import com.example.productcatalog.attribute.AttributeType;
import com.example.productcatalog.category.CategoryService;
import com.example.productcatalog.category.EffectiveAttribute;
import com.example.productcatalog.product.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.sql.Types;
import java.util.*;

@Service
public class CatalogGenerator {
    private static final Logger log = LoggerFactory.getLogger(CatalogGenerator.class);
    private static final String[] DOMAINS = {"Electronics", "Books", "Clothing", "Home", "Sports", "Beauty"};
    private static final String[][] SECTIONS = {
            {"Computers", "Audio", "Cameras", "Accessories", "Smart devices"},
            {"Fiction", "Science", "History", "Children", "Travel"},
            {"Shirts", "Jackets", "Shoes", "Trousers", "Accessories"},
            {"Furniture", "Lighting", "Kitchen", "Storage", "Decor"},
            {"Cycling", "Running", "Fitness", "Camping", "Swimming"},
            {"Skin care", "Hair care", "Fragrance", "Makeup", "Wellness"}};
    private static final String[][] ITEMS = {
            {"Wireless headphones", "Compact camera", "Portable speaker", "Office monitor"},
            {"Mystery novel", "Science handbook", "Travel guide", "Illustrated story"},
            {"Cotton shirt", "Outdoor jacket", "Running shoes", "Everyday trousers"},
            {"Desk lamp", "Kitchen organiser", "Reading chair", "Storage basket"},
            {"Fitness band", "Cycling helmet", "Camping mat", "Training bottle"},
            {"Daily moisturiser", "Gentle shampoo", "Fresh fragrance", "Travel care set"}};
    private static final String[] QUALITIES = {"Classic", "Essential", "Premium", "Compact", "Eco", "Studio"};
    private static final String[] BRANDS = {"Northstar", "Evergreen", "Meridian", "Bluebird", "Summit", "Oakwood"};
    private static final String[] COLOURS = {"Black", "White", "Blue", "Green", "Red", "Grey", "Beige", "Navy", "Brown", "Pink", "Silver", "Gold"};
    private static final String[] MATERIALS = {"Cotton", "Steel", "Wood", "Glass", "Aluminium", "Leather", "Wool", "Ceramic", "Linen", "Polyester", "Silicone", "Paper"};
    private static final String[] SHARED = {"brand", "origin", "warranty_months", "refurbished", "colour", "material", "weight", "description"};
    private static final AttributeType[] TYPES = {AttributeType.DICTIONARY, AttributeType.TEXT, AttributeType.NUMBER,
            AttributeType.BOOLEAN, AttributeType.DICTIONARY, AttributeType.DICTIONARY, AttributeType.NUMBER, AttributeType.TEXT};
    private final JdbcTemplate jdbc;
    private final CategoryService categories;
    private final ProductValidator validator;
    private final TransactionTemplate transaction;

    public CatalogGenerator(JdbcTemplate jdbc, CategoryService categories, ProductValidator validator,
                            PlatformTransactionManager transactions) {
        this.jdbc = jdbc;
        this.categories = categories;
        this.validator = validator;
        transaction = new TransactionTemplate(transactions);
        transaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    private record Category(long id, Long parentId, int domain, int depth, String name) {}
    private record Definition(String code, String name, AttributeType type, boolean multi, Long dictionaryId) {}
    private record Metadata(List<Category> categories, List<Category> featured, Map<Long, List<EffectiveAttribute>> effective,
                            Map<Long, List<Long>> dictionaryIds, Map<Long, Long> membership) {}
    public record Report(long products, long categories, long attributes, long dictionaryValues,
                         long productValues, long metadataMillis, long productsMillis, long totalMillis) {}

    /** Explicit invocation only. A failed run leaves committed batches intact and cannot be resumed automatically. */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public Report generate(GeneratorSettings settings) {
        long started = System.nanoTime();
        Random random = new Random(settings.seed());
        Metadata metadata = transaction.execute(status -> createMetadata(settings, random));
        long metadataMillis = elapsed(started);
        log.info("Generator metadata: categories={}, attributes={}, dictionary_values={}, elapsed_ms={}",
                settings.categories(), settings.attributes(), settings.dictionaryValues() + 24, metadataMillis);
        long productsStarted = System.nanoTime();
        long valueCount = 0;
        for (int first = 0; first < settings.products(); first += settings.batchSize()) {
            int from = first;
            int to = Math.min(first + settings.batchSize(), settings.products());
            long batchStarted = System.nanoTime();
            long count = transaction.execute(status -> createProducts(settings, metadata, random, from, to));
            valueCount += count;
            log.info("Generator progress: products={}/{}, product_values={}, batch_values={}, batch_ms={}, products_elapsed_ms={}",
                    to, settings.products(), valueCount, count, elapsed(batchStarted), elapsed(productsStarted));
        }
        Report report = new Report(settings.products(), settings.categories(), settings.attributes(),
                settings.dictionaryValues() + 24L, valueCount, metadataMillis, elapsed(productsStarted), elapsed(started));
        log.info("Generator completed: {}", report);
        return report;
    }

    private Metadata createMetadata(GeneratorSettings settings, Random random) {
        // Serialize the emptiness check with metadata creation, without deleting or resetting anything.
        jdbc.execute("lock table category, attribute, category_attribute, dictionary, dictionary_value, product, product_attribute in exclusive mode");
        boolean occupied = Boolean.TRUE.equals(jdbc.queryForObject("""
                select exists(select 1 from category) or exists(select 1 from attribute)
                    or exists(select 1 from category_attribute) or exists(select 1 from dictionary)
                    or exists(select 1 from dictionary_value) or exists(select 1 from product)
                    or exists(select 1 from product_attribute)
                """, Boolean.class));
        if (occupied) throw new IllegalStateException("Generator refused: domain tables are not empty. Use a separate empty database; no data was removed.");
        List<Category> tree = new ArrayList<>();
        for (int domain = 0; domain < DOMAINS.length; domain++)
            tree.add(insertCategory(DOMAINS[domain], null, domain, 1));
        for (int i = DOMAINS.length; i < settings.categories(); i++) {
            int domain = i < 6 + settings.maxDepth() - 1 ? 0 : domain(random);
            Category parent;
            if (i < 6 + settings.maxDepth() - 1) parent = tree.get(i == 6 ? 0 : i - 1);
            else {
                List<Category> eligible = tree.stream().filter(c -> c.domain() == domain && c.depth() < settings.maxDepth()).toList();
                parent = eligible.isEmpty() ? null : random.nextDouble() < .35 ? tree.get(domain) : eligible.get(random.nextInt(eligible.size()));
            }
            String name = SECTIONS[domain][i % 5] + " collection " + String.format(Locale.ROOT, "%03d", i + 1);
            tree.add(insertCategory(name, parent, domain, parent == null ? 1 : parent.depth() + 1));
        }
        long brands = insertDictionary("Brands");
        long colours = insertDictionary("Colours");
        long materials = insertDictionary("Materials");
        jdbc.update("""
                insert into dictionary_value(dictionary_id,value)
                select ?, (array['Northstar','Evergreen','Meridian','Bluebird','Summit','Oakwood'])[1 + mod(n - 1, 6)]
                    || ' Brand ' || lpad(cast(n as text),8,'0') from generate_series(1,?) n
                """, brands, settings.dictionaryValues());
        for (String colour : COLOURS) jdbc.update("insert into dictionary_value(dictionary_id,value) values (?,?)", colours, colour);
        for (String material : MATERIALS) jdbc.update("insert into dictionary_value(dictionary_id,value) values (?,?)", materials, material);
        Map<Long, List<Long>> dictionaryIds = new HashMap<>();
        Map<Long, Long> membership = new HashMap<>();
        for (Long dictionary : List.of(brands, colours, materials)) {
            List<Long> ids = jdbc.queryForList("select id from dictionary_value where dictionary_id=? order by id", Long.class, dictionary);
            dictionaryIds.put(dictionary, ids);
            ids.forEach(id -> membership.put(id, dictionary));
        }
        List<Definition> definitions = new ArrayList<>();
        List<Object[]> rows = new ArrayList<>();
        for (int i = 0; i < settings.attributes(); i++) {
            int domain = Math.floorMod(i - 8, 6);
            AttributeType type = i < 8 ? TYPES[i] : AttributeType.values()[(i - 8) % 4];
            boolean multi = i == 4 || i == 5 || i >= 8 && i % 7 == 0;
            Long dictionary = type != AttributeType.DICTIONARY ? null : i == 4 ? colours : i == 5 ? materials : brands;
            String code = i < 8 ? SHARED[i] : DOMAINS[domain].toLowerCase(Locale.ROOT) + "_detail_" + i;
            String name = i < 8 ? SHARED[i].replace('_', ' ') :
                    DOMAINS[domain] + " " + switch (type) {
                        case TEXT -> "feature";
                        case NUMBER -> "measurement";
                        case BOOLEAN -> "certification";
                        case DICTIONARY -> "collection";
                    } + " " + i;
            Definition definition = new Definition(code, name, type, multi, dictionary);
            definitions.add(definition);
            rows.add(new Object[]{code, name, type.name(), multi, dictionary});
        }
        jdbc.batchUpdate("insert into attribute(code,name,type,multi_valued,dictionary_id) values (?,?,?,?,?)",
                rows, new int[]{Types.VARCHAR, Types.VARCHAR, Types.VARCHAR, Types.BOOLEAN, Types.BIGINT});
        List<Object[]> assignments = new ArrayList<>();
        for (int i = 0; i < definitions.size(); i++) {
            var definition = definitions.get(i);
            if (i < 8) {
                for (int domain = 0; domain < 6; domain++)
                    assignments.add(new Object[]{tree.get(domain).id(), definition.code(), i == 0 || i == 1 || i == 3 || i == 4});
            } else {
                int domain = (i - 8) % 6;
                // Base domain definitions are shared by descendants; extra definitions are attached deeper.
                var candidates = tree.stream().filter(c -> c.domain() == domain && c.parentId() != null).toList();
                Category assigned = (i - 8) / 6 < 16 || candidates.isEmpty() ? tree.get(domain) : candidates.get(random.nextInt(candidates.size()));
                assignments.add(new Object[]{assigned.id(), definition.code(), i % 11 == 0});
            }
        }
        for (Category category : tree) if (category.parentId() != null) {
            // Required-OR example: descendants cannot weaken the inherited colour requirement.
            assignments.add(new Object[]{category.id(), "colour", false});
        }
        jdbc.batchUpdate("insert into category_attribute(category_id,attribute_code,required) values (?,?,?)",
                assignments, new int[]{Types.BIGINT, Types.VARCHAR, Types.BOOLEAN});
        Set<Long> categoryIds = new HashSet<>();
        tree.forEach(c -> categoryIds.add(c.id()));
        List<Category> featured = new ArrayList<>();
        for (int domain = 0; domain < 6; domain++) {
            int selected = domain;
            featured.add(tree.stream().filter(c -> c.domain() == selected)
                    .max(Comparator.comparingInt(Category::depth).thenComparingLong(Category::id)).orElseThrow());
        }
        return new Metadata(tree, featured, categories.getEffectiveAttributes(categoryIds), dictionaryIds, membership);
    }

    private long createProducts(GeneratorSettings settings, Metadata metadata, Random random, int from, int to) {
        List<Object[]> products = new ArrayList<>();
        List<Object[]> values = new ArrayList<>();
        for (int i = from; i < to; i++) {
            int chosenDomain = domain(random);
            Category category = random.nextDouble() < .7
                    ? metadata.featured().get(chosenDomain)
                    : metadata.categories().get(random.nextInt(metadata.categories().size()));
            int domain = category.domain();
            ProductStatus status = i % 3 == 0 ? ProductStatus.DRAFT : ProductStatus.ACTIVE;
            String ean = String.format(Locale.ROOT, "%013d", i + 1L);
            String name = QUALITIES[random.nextInt(QUALITIES.length)] + " " + ITEMS[domain][random.nextInt(4)] + " " + (i + 1);
            List<EffectiveAttribute> definitions = metadata.effective().get(category.id());
            List<ProductValueInput> inputs = new ArrayList<>();
            int goal = status == ProductStatus.ACTIVE ? 17 + random.nextInt(8) : 14 + random.nextInt(9);
            double missingChance = status == ProductStatus.ACTIVE ? 0 : ((i / 3) % 4) / 3.0;
            for (var definition : definitions) if (definition.required() && random.nextDouble() >= missingChance)
                inputs.addAll(sample(definition, metadata, random, i, 1));
            List<EffectiveAttribute> optional = new ArrayList<>(definitions.stream().filter(d -> !d.required()).toList());
            Collections.shuffle(optional, random);
            for (var definition : optional) {
                if (inputs.size() >= goal) break;
                int count = definition.multiValued() ? Math.min(goal - inputs.size(), 1 + random.nextInt(3)) : 1;
                inputs.addAll(sample(definition, metadata, random, i, count));
            }
            validator.validatePrepared(name, status, definitions, inputs, metadata.membership());
            long secondsAgo = (long) (Math.pow(random.nextDouble(), 2) * 365 * 86400);
            products.add(new Object[]{ean, name, category.id(), status.name(), OffsetDateTime.ofInstant(settings.referenceTime().minusSeconds(secondsAgo), ZoneOffset.UTC), 0L});
            for (var value : inputs)
                values.add(new Object[]{ean, value.attributeCode(), value.textValue(), value.numberValue(), value.booleanValue(), value.dictionaryValueId()});
        }
        jdbc.batchUpdate("insert into product(ean,name,category_id,status,updated_at,version) values (?,?,?,?,?,?)",
                products, new int[]{Types.VARCHAR, Types.VARCHAR, Types.BIGINT, Types.VARCHAR, Types.TIMESTAMP_WITH_TIMEZONE, Types.BIGINT});
        for (int first = 0; first < values.size(); first += 1000)
            jdbc.batchUpdate("""
                    insert into product_attribute(product_ean,attribute_code,text_value,number_value,boolean_value,dictionary_value_id)
                    values (?,?,?,?,?,?)
                    """, values.subList(first, Math.min(first + 1000, values.size())),
                    new int[]{Types.VARCHAR, Types.VARCHAR, Types.VARCHAR, Types.NUMERIC, Types.BOOLEAN, Types.BIGINT});
        return values.size();
    }

    private List<ProductValueInput> sample(EffectiveAttribute definition, Metadata metadata, Random random, int product, int count) {
        List<ProductValueInput> result = new ArrayList<>();
        Set<Long> used = new HashSet<>();
        for (int i = 0; i < count; i++) {
            String text = null;
            BigDecimal number = null;
            Boolean bool = null;
            Long dictionary = null;
            switch (definition.type()) {
                case TEXT -> text = definition.code().equals("origin") ? new String[]{"Poland", "Germany", "France", "Italy", "Japan"}[random.nextInt(5)]
                        : definition.name() + " " + QUALITIES[random.nextInt(QUALITIES.length)] + " " + (product + i + 1);
                case NUMBER -> number = random.nextInt(10) == 0 ? BigDecimal.ZERO : BigDecimal.valueOf(random.nextInt(100_000), 2);
                case BOOLEAN -> bool = random.nextBoolean();
                case DICTIONARY -> {
                    var choices = metadata.dictionaryIds().get(definition.dictionaryId());
                    do {
                        int bound = random.nextDouble() < .8 ? Math.min(10, choices.size()) : choices.size();
                        dictionary = choices.get(random.nextInt(bound));
                    } while (!used.add(dictionary));
                }
            }
            result.add(new ProductValueInput(definition.code(), text, number, bool, dictionary));
        }
        return result;
    }

    private Category insertCategory(String name, Category parent, int domain, int depth) {
        Long parentId = parent == null ? null : parent.id();
        long id = jdbc.queryForObject("insert into category(name,parent_id) values (?,?) returning id", Long.class, name, parentId);
        return new Category(id, parentId, domain, depth, name);
    }
    private long insertDictionary(String name) {
        return jdbc.queryForObject("insert into dictionary(name) values (?) returning id", Long.class, name);
    }
    private int domain(Random random) {
        int n = random.nextInt(100);
        return n < 35 ? 0 : n < 55 ? 1 : n < 73 ? 2 : n < 85 ? 3 : n < 95 ? 4 : 5;
    }
    private static long elapsed(long started) { return (System.nanoTime() - started) / 1_000_000; }
}
