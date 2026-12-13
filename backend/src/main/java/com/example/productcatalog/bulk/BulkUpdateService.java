package com.example.productcatalog.bulk;

import com.example.productcatalog.attribute.AttributeRepository;
import com.example.productcatalog.category.CategoryService;
import com.example.productcatalog.category.EffectiveAttribute;
import com.example.productcatalog.product.*;
import com.example.productcatalog.shared.ProductValidationException;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import java.util.*;
import java.util.stream.Collectors;
import static com.example.productcatalog.bulk.BulkUpdateResponse.Reason.*;

@Service
public class BulkUpdateService {
    public static final int BATCH_SIZE = 100;
    private static final int EXAMPLES_PER_REASON = 5;
    private final BulkRepository repository;
    private final ProductFilterResolver filters;
    private final ProductValidator validator;
    private final AttributeRepository attributes;
    private final CategoryService categories;
    private final TransactionTemplate read;
    private final TransactionTemplate write;

    public BulkUpdateService(BulkRepository repository, ProductFilterResolver filters, ProductValidator validator,
                             AttributeRepository attributes, CategoryService categories, PlatformTransactionManager transactions) {
        this.repository = repository;
        this.filters = filters;
        this.validator = validator;
        this.attributes = attributes;
        this.categories = categories;
        this.read = new TransactionTemplate(transactions);
        read.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        read.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
        read.setReadOnly(true);
        this.write = new TransactionTemplate(transactions);
        write.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        write.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    record Prepared(List<BulkRepository.Target> targets, Map<Long, Long> membership) {}
    record Outcome(String ean, BulkUpdateResponse.Reason reason) {}

    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public BulkUpdateResponse update(BulkUpdateRequest request) {
        Prepared prepared = read.execute(tx -> prepare(request));
        Map<BulkUpdateResponse.Reason, Long> counts = new EnumMap<>(BulkUpdateResponse.Reason.class);
        Map<BulkUpdateResponse.Reason, List<String>> examples = new EnumMap<>(BulkUpdateResponse.Reason.class);
        long updated = 0;
        var targets = prepared.targets();
        for (int start = 0; start < targets.size(); start += BATCH_SIZE) {
            var outcomes = processIsolated(targets.subList(start, Math.min(start + BATCH_SIZE, targets.size())), request, prepared.membership());
            for (var outcome : outcomes) {
                if (outcome.reason() == null) { updated++; continue; }
                counts.merge(outcome.reason(), 1L, Long::sum);
                var sample = examples.computeIfAbsent(outcome.reason(), key -> new ArrayList<>());
                if (sample.size() < EXAMPLES_PER_REASON) sample.add(outcome.ean());
            }
        }
        long skipped = counts.getOrDefault(NOT_FOUND, 0L) + counts.getOrDefault(NOT_APPLICABLE, 0L);
        long failed = targets.size() - updated - skipped;
        var problems = counts.entrySet().stream().map(entry -> new BulkUpdateResponse.Problem(
                entry.getKey(), entry.getValue(), List.copyOf(examples.get(entry.getKey())))).toList();
        return new BulkUpdateResponse(targets.size(), updated, skipped, failed, problems);
    }

    private Prepared prepare(BulkUpdateRequest request) {
        if (request.mode() == null || request.attributeCode() == null || request.attributeCode().isBlank()
                || request.values() == null || request.values().isEmpty() || request.values().size() > 1000)
            throw new IllegalArgumentException("Explicit mode, attributeCode and 1–1000 replacement values are required");
        for (var value : request.values())
            if (value == null || !request.attributeCode().equals(value.attributeCode()))
                throw new IllegalArgumentException("Every replacement must use the requested attributeCode");
        var attribute = attributes.findById(request.attributeCode()).orElseThrow(() -> new IllegalArgumentException("Unknown attributeCode"));
        var membership = validator.dictionaryMembership(request.values());
        var definition = new EffectiveAttribute(attribute.getCode(), attribute.getName(), attribute.getType(), false,
                attribute.isMultiValued(), attribute.getDictionary() == null ? null : attribute.getDictionary().getId());
        try {
            validator.validatePrepared("Bulk replacement", ProductStatus.DRAFT, List.of(definition), request.values(), membership);
        } catch (ProductValidationException failure) {
            Map<String, String> errors = new LinkedHashMap<>();
            failure.getErrors().forEach((field, message) -> errors.put(field.replaceFirst("^attributes", "values"), message));
            throw new ProductValidationException(errors);
        }
        List<BulkRepository.Target> targets;
        if (request.mode() == BulkUpdateRequest.SelectionMode.EXPLICIT) {
            if (request.filter() != null || request.eans() == null || request.eans().isEmpty())
                throw new IllegalArgumentException("EXPLICIT requires a nonempty EAN list and no filter");
            if (request.eans().stream().anyMatch(ean -> ean == null || !ean.matches("[0-9]{1,13}")))
                throw new IllegalArgumentException("EAN must contain 1 to 13 digits");
            List<String> requested = request.eans().stream().distinct().sorted().toList();
            Map<String, Long> found = new HashMap<>();
            for (int start = 0; start < requested.size(); start += 1000) {
                var chunk = requested.subList(start, Math.min(start + 1000, requested.size()));
                repository.select(new ProductPredicate("p.ean in (:ids)", Map.of("ids", chunk)))
                        .forEach(target -> found.put(target.ean(), target.version()));
            }
            targets = requested.stream().map(ean -> new BulkRepository.Target(ean, found.get(ean))).toList();
        } else {
            if (request.eans() != null) throw new IllegalArgumentException("FILTERED must not contain eans");
            ProductFilter filter = request.filter() == null ? new ProductFilter(null, null, null, null, null) : request.filter();
            targets = repository.select(filters.resolve(filter));
        }
        return new Prepared(targets, membership);
    }

    private List<Outcome> processIsolated(List<BulkRepository.Target> targets, BulkUpdateRequest request, Map<Long, Long> membership) {
        try {
            // execute returns only after commit; rolled-back attempts never enter the response counters.
            return write.execute(tx -> process(targets, request, membership));
        } catch (DataAccessException failure) {
            if (targets.size() == 1) return List.of(new Outcome(targets.getFirst().ean(), WRITE_ERROR));
            int middle = targets.size() / 2;
            List<Outcome> result = new ArrayList<>(processIsolated(targets.subList(0, middle), request, membership));
            result.addAll(processIsolated(targets.subList(middle, targets.size()), request, membership));
            return result;
        }
    }

    private List<Outcome> process(List<BulkRepository.Target> targets, BulkUpdateRequest request, Map<Long, Long> membership) {
        var snapshot = repository.snapshot(targets);
        var states = snapshot.states();
        var definitions = categories.getEffectiveAttributes(states.values().stream().map(BulkRepository.State::categoryId).collect(Collectors.toSet()));
        Map<String, List<ProductValueInput>> stored = new HashMap<>();
        Map<Long, Long> dictionaries = new HashMap<>(membership);
        for (var row : snapshot.values()) {
            stored.computeIfAbsent(row.ean(), key -> new ArrayList<>()).add(row.value());
            if (row.value().dictionaryValueId() != null) dictionaries.put(row.value().dictionaryValueId(), row.dictionaryId());
        }
        List<Outcome> outcomes = new ArrayList<>();
        List<BulkRepository.Target> valid = new ArrayList<>();
        for (var target : targets) {
            var state = states.get(target.ean());
            if (target.version() == null || state == null) { outcomes.add(new Outcome(target.ean(), NOT_FOUND)); continue; }
            if (state.version() != target.version()) { outcomes.add(new Outcome(target.ean(), VERSION_CONFLICT)); continue; }
            var effective = definitions.get(state.categoryId());
            if (effective.stream().noneMatch(a -> a.code().equals(request.attributeCode()))) {
                outcomes.add(new Outcome(target.ean(), NOT_APPLICABLE)); continue;
            }
            List<ProductValueInput> finalValues = new ArrayList<>();
            stored.getOrDefault(target.ean(), List.of()).stream()
                    .filter(value -> !value.attributeCode().equals(request.attributeCode())).forEach(finalValues::add);
            finalValues.addAll(request.values());
            try {
                validator.validatePrepared(state.name(), state.status(), effective, finalValues, dictionaries);
                valid.add(target);
            } catch (ProductValidationException failure) { outcomes.add(new Outcome(target.ean(), VALIDATION)); }
        }
        if (!valid.isEmpty()) {
            Set<String> written = repository.writeParents(valid);
            if (!written.isEmpty()) repository.replace(written, request.attributeCode(), request.values());
            for (var target : valid) outcomes.add(new Outcome(target.ean(), written.contains(target.ean()) ? null : VERSION_CONFLICT));
        }
        return outcomes;
    }
}
