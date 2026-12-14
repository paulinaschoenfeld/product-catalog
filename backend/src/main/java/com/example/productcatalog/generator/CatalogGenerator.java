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
    private static final String[] DOMAINS = SampleCatalog.DOMAINS;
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

    private record Category(long id, Long parentId, int domain, int depth, String name, int section, String item) {}
    private record Definition(String code, String name, AttributeType type, boolean multi, Long dictionaryId) {}
    private record Metadata(List<Category> categories, List<Category> featured, Map<Long, List<EffectiveAttribute>> effective,
                            Map<Long, List<Long>> dictionaryIds, Map<Long, Long> membership, Map<String, SampleCatalog.Spec> specs) {}
    public record Report(long dictionaries, long products, long categories, long attributes, long dictionaryValues,
                         long productValues, long metadataMillis, long productsMillis, long totalMillis) {}

    /** Explicit invocation only. A failed run leaves committed batches intact and cannot be resumed automatically. */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public Report generate(GeneratorSettings settings) {
        long started = System.nanoTime();
        Random random = new Random(settings.seed());
        Metadata metadata = transaction.execute(status -> createMetadata(settings, random));
        long metadataMillis = elapsed(started);
        log.info("Generator metadata: categories={}, attributes={}, dictionaries={}, dictionary_values={}, elapsed_ms={}",
                settings.categories(), settings.attributes(), metadata.dictionaryIds().size(), metadata.membership().size(), metadataMillis);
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
        Report report = new Report(metadata.dictionaryIds().size(), settings.products(), settings.categories(), settings.attributes(),
                metadata.membership().size(), valueCount, metadataMillis, elapsed(productsStarted), elapsed(started));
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
            int selected = i < 11 ? 0 : (i - 11) % 6;
            Category parent;
            if (i < 6 + settings.maxDepth() - 1) parent = tree.get(i == 6 ? 0 : i - 1);
            else {
                var eligible = tree.stream().filter(c -> c.domain() == selected && c.depth() < settings.maxDepth()
                        && tree.stream().filter(child -> Objects.equals(child.parentId(), c.id())).count() < 5).toList();
                if (eligible.isEmpty()) eligible = tree.stream().filter(c -> c.domain() == selected && c.depth() < settings.maxDepth()).toList();
                parent = eligible.isEmpty() ? null : eligible.get(random.nextInt(eligible.size()));
            }
            Long chosenParent = parent == null ? null : parent.id();
            int siblings = (int) tree.stream().filter(c -> Objects.equals(c.parentId(), chosenParent)).count();
            int section = parent == null || parent.depth() == 1 ? siblings % 5 : parent.section();
            String item = parent == null || parent.depth() <= 2 ? SampleCatalog.kind(selected, section, siblings % 5) : parent.item();
            String name = parent != null && parent.depth() == 1 ? SampleCatalog.section(selected, section) : item;
            if (parent != null && parent.depth() >= 3) {
                String[][] uses = {
                        {"Everyday use","Professional use","Travel use","Studio use","Outdoor use"},
                        {"Illustrated editions","Hardcover editions","Paperback editions","Large-print editions","Pocket editions"},
                        {"Everyday wear","Workwear","Outdoor wear","Occasion wear","Travel wear"},
                        {"Modern style","Traditional style","Minimalist style","Rustic style","Industrial style"},
                        {"Beginner equipment","Intermediate equipment","Advanced equipment","Competition equipment","Recreational equipment"},
                        {"Daily care","Professional care","Travel sizes","Sensitive formulas","Gift collections"}};
                name = parent.depth() == 3 ? uses[selected][siblings % 5]
                        : parent.depth() == 4 ? new String[]{"Essentials","Signature line","Studio line","Heritage line","Limited editions"}[siblings % 5]
                        : new String[]{"Starter kits","Single items","Twin packs","Accessory bundles","Gift sets"}[siblings % 5];
                if (selected == 0 && parent.depth() == 3 && item.equals("Laptops") && siblings == 0) name = "Gaming laptops";
            }
            String base = name;
            int variant = 1;
            while (true) {
                String candidate = name;
                Long parentId = parent == null ? null : parent.id();
                if (tree.stream().noneMatch(c -> Objects.equals(c.parentId(), parentId) && c.name().equals(candidate))) break;
                name = base + " - " + new String[]{"Everyday range", "Travel range", "Premium range", "Studio range", "Heritage range"}[(variant - 1) % 5] + (variant > 5 ? " " + ((variant - 1) / 5 + 1) : "");
                variant++;
            }
            tree.add(insertCategory(name, parent, selected, parent == null ? 1 : parent.depth() + 1, section, item));
        }
        Map<Long, List<Long>> dictionaryIds = new HashMap<>();
        Map<Long, Long> membership = new HashMap<>();
        Map<String, SampleCatalog.Spec> specs = new HashMap<>();
        long brands = insertDictionary("Manufacturers and publishers");
        jdbc.update("""
                insert into dictionary_value(dictionary_id,value)
                select ?, (array['Amber','Blue','Cedar','Dawn','Elm','Fern','Golden','Harbour','Ivory','Juniper',
                    'Maple','North','Oak','Pine','River','Silver','Stone','Sun','Willow','Woodland'])[1 + mod(n - 1,20)]
                    || ' ' || (array['Brook','Cloud','Cove','Creek','Dale','Field','Forest','Garden','Glen','Grove',
                    'Harbour','Haven','Hill','Lake','Leaf','Meadow','Mill','Moon','Park','Peak','Ridge','Shore','Spring','Vale','Wood'])[1 + mod((n - 1) / 20,25)]
                    || ' ' || (array['Atlas','Beacon','Crown','Discovery','Echo','Focus','Horizon','Origin','Pioneer','Vista'])[1 + mod((n - 1) / 500,10)]
                    || ' ' || (array['Works','House','Studio','Company','Workshop','Collective','Design','Industries','Trading','Partners'])[1 + mod((n - 1) / 5000,10)]
                    || case when n > 50000 then ' International ' || cast((n - 1) / 50000 as text) else '' end
                from generate_series(1,?) n
                """, brands, settings.dictionaryValues());
        List<Definition> definitions = new ArrayList<>();
        List<Object[]> rows = new ArrayList<>();
        for (int i = 0; i < settings.attributes(); i++) {
            SampleCatalog.Spec spec = SampleCatalog.spec(i);
            specs.put(spec.code(), spec);
            AttributeType type = spec.type();
            boolean multi = spec.multi();
            Long dictionary = null;
            if (type == AttributeType.DICTIONARY) {
                if (spec.name().equals("Brand")) dictionary = brands;
                else {
                    dictionary = insertDictionary(DOMAINS[spec.domain()] + " " + spec.name());
                    for (String value : spec.choices()) jdbc.update("insert into dictionary_value(dictionary_id,value) values (?,?)", dictionary, value);
                }
            }
            String code = spec.code();
            String name = spec.name();
            Definition definition = new Definition(code, name, type, multi, dictionary);
            definitions.add(definition);
            rows.add(new Object[]{code, name, type.name(), multi, dictionary});
        }
        jdbc.batchUpdate("insert into attribute(code,name,type,multi_valued,dictionary_id) values (?,?,?,?,?)",
                rows, new int[]{Types.VARCHAR, Types.VARCHAR, Types.VARCHAR, Types.BOOLEAN, Types.BIGINT});
        for (long dictionary : jdbc.queryForList("select id from dictionary order by id", Long.class)) {
            var ids = jdbc.queryForList("select id from dictionary_value where dictionary_id=? order by id", Long.class, dictionary);
            dictionaryIds.put(dictionary, ids);
            ids.forEach(id -> membership.put(id, dictionary));
        }
        List<Object[]> assignments = new ArrayList<>();
        for (Definition definition : definitions) {
            var spec = specs.get(definition.code());
            for (Category category : tree) {
                if (category.domain() != spec.domain()) continue;
                if (spec.section() == -1 && category.parentId() == null || spec.section() == category.section() && category.depth() == 3 && SampleCatalog.applies(spec, category.item()))
                    assignments.add(new Object[]{category.id(), definition.code(), spec.code().equals(DOMAINS[spec.domain()].toLowerCase(Locale.ROOT) + "_" + new String[]{"model","author","size","brand","brand","brand"}[spec.domain()]) || definition.type() == AttributeType.BOOLEAN});
            }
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
        return new Metadata(tree, featured, categories.getEffectiveAttributes(categoryIds), dictionaryIds, membership, specs);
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
            String name = new String[]{"Orion", "Silverleaf", "Harbour", "Forma", "Trailway", "Botanical"}[domain] + " " + category.item() + " " + (i + 1);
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
        var spec = metadata.specs().get(definition.code());
        List<String> textChoices = new ArrayList<>(List.of(spec.choices()));
        if (definition.type() == AttributeType.TEXT) Collections.shuffle(textChoices, random);
        int available = definition.type() == AttributeType.DICTIONARY ? metadata.dictionaryIds().get(definition.dictionaryId()).size()
                : definition.type() == AttributeType.TEXT ? textChoices.size() : count;
        for (int i = 0; i < Math.min(count, available); i++) {
            String text = null;
            BigDecimal number = null;
            Boolean bool = null;
            Long dictionary = null;
            switch (definition.type()) {
                case TEXT -> text = textChoices.get(i);
                case NUMBER -> number = SampleCatalog.number(metadata.specs().get(definition.code()), random);
                case BOOLEAN -> bool = random.nextBoolean();
                case DICTIONARY -> {
                    var choices = metadata.dictionaryIds().get(definition.dictionaryId());
                    do {
                        int bound = random.nextDouble() < .8 ? Math.min(choices.size() > 10 ? 10 : 2, choices.size()) : choices.size();
                        dictionary = choices.get(random.nextInt(bound));
                    } while (!used.add(dictionary));
                }
            }
            result.add(new ProductValueInput(definition.code(), text, number, bool, dictionary));
        }
        return result;
    }

    private Category insertCategory(String name, Category parent, int domain, int depth) {
        return insertCategory(name, parent, domain, depth, -1, SampleCatalog.kind(domain, 0, 0));
    }
    private Category insertCategory(String name, Category parent, int domain, int depth, int section, String item) {
        Long parentId = parent == null ? null : parent.id();
        long id = jdbc.queryForObject("insert into category(name,parent_id) values (?,?) returning id", Long.class, name, parentId);
        return new Category(id, parentId, domain, depth, name, section, item);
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
