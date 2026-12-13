package com.example.productcatalog.category;

import com.example.productcatalog.shared.ConflictException;
import com.example.productcatalog.shared.ResourceNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;
import java.util.*;

@Service
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class CategoryService {
    private final CategoryReadRepository repository;
    public CategoryService(CategoryReadRepository repository) { this.repository = repository; }

    public List<CategoryNode> getTree() {
        List<CategoryReadRepository.Row> rows = repository.hierarchy();
        Map<Long, List<Long>> children = children(rows);
        List<Long> roots = rows.stream().filter(r -> r.parentId() == null).map(CategoryReadRepository.Row::id).toList();
        List<Long> order = new ArrayList<>();
        Deque<Long> queue = new ArrayDeque<>(roots);
        Set<Long> visited = new HashSet<>();
        while (!queue.isEmpty()) {
            Long id = queue.removeFirst();
            if (!visited.add(id)) throw cycle();
            order.add(id);
            queue.addAll(children.getOrDefault(id, List.of()));
        }
        if (visited.size() != rows.size()) throw cycle();
        Map<Long, CategoryReadRepository.Row> indexed = index(rows);
        Map<Long, CategoryNode> nodes = new HashMap<>();
        // Build from leaves upward without recursive calls or per-category SQL.
        for (Long id : order.reversed()) {
            nodes.put(id, new CategoryNode(id, indexed.get(id).name(),
                    children.getOrDefault(id, List.of()).stream().map(nodes::get).toList()));
        }
        return roots.stream().map(nodes::get).toList();
    }

    public List<CategoryPathElement> getPath(Long id) {
        return ancestors(id, index(repository.hierarchy())).reversed().stream()
                .map(r -> new CategoryPathElement(r.id(), r.name())).toList();
    }

    /** Resolves a page's distinct categories from one hierarchy query. */
    public Map<Long, List<CategoryPathElement>> getPaths(Set<Long> ids) {
        Map<Long, CategoryReadRepository.Row> rows = index(repository.hierarchy());
        Map<Long, List<CategoryPathElement>> result = new HashMap<>();
        for (Long id : ids) {
            result.put(id, ancestors(id, rows).reversed().stream()
                    .map(row -> new CategoryPathElement(row.id(), row.name())).toList());
        }
        return Map.copyOf(result);
    }

    /** Returns descendants only; the selected category itself is excluded. */
    public List<Long> getDescendantIds(Long id) {
        List<CategoryReadRepository.Row> rows = repository.hierarchy();
        Map<Long, CategoryReadRepository.Row> indexed = index(rows);
        ancestors(id, indexed); // Validate existence and the parent chain.
        Map<Long, List<Long>> children = children(rows);
        Set<Long> visited = new HashSet<>();
        visited.add(id);
        Deque<Long> queue = new ArrayDeque<>(children.getOrDefault(id, List.of()));
        List<Long> result = new ArrayList<>();
        while (!queue.isEmpty()) {
            Long child = queue.removeFirst();
            if (!visited.add(child)) throw cycle();
            result.add(child);
            queue.addAll(children.getOrDefault(child, List.of()));
        }
        return List.copyOf(result);
    }

    public List<EffectiveAttribute> getEffectiveAttributes(Long id) {
        return getEffectiveAttributes(Set.of(id)).get(id);
    }

    /** Shares hierarchy and assignment reads across all categories in a write batch. */
    public Map<Long, List<EffectiveAttribute>> getEffectiveAttributes(Set<Long> ids) {
        var rows = index(repository.hierarchy());
        Map<Long, List<Long>> chains = new HashMap<>();
        Set<Long> all = new HashSet<>();
        for (Long id : ids) {
            var chain = ancestors(id, rows).stream().map(CategoryReadRepository.Row::id).toList();
            chains.put(id, chain);
            all.addAll(chain);
        }
        Map<Long, List<EffectiveAttribute>> assignments = new HashMap<>();
        for (var assignment : repository.assignments(all))
            assignments.computeIfAbsent(assignment.categoryId(), key -> new ArrayList<>()).add(assignment.attribute());
        Map<Long, List<EffectiveAttribute>> result = new HashMap<>();
        chains.forEach((id, chain) -> {
            Map<String, EffectiveAttribute> merged = new TreeMap<>();
            for (Long ancestor : chain) for (var attribute : assignments.getOrDefault(ancestor, List.of()))
                merged.merge(attribute.code(), attribute, (a, b) -> new EffectiveAttribute(a.code(), a.name(), a.type(),
                        a.required() || b.required(), a.multiValued(), a.dictionaryId()));
            result.put(id, List.copyOf(merged.values()));
        });
        return Map.copyOf(result);
    }

    private List<CategoryReadRepository.Row> ancestors(Long id, Map<Long, CategoryReadRepository.Row> rows) {
        if (!rows.containsKey(id)) throw new ResourceNotFoundException("Category " + id + " does not exist");
        List<CategoryReadRepository.Row> result = new ArrayList<>();
        Set<Long> visited = new HashSet<>();
        while (id != null) {
            if (!visited.add(id)) throw cycle();
            CategoryReadRepository.Row row = rows.get(id);
            if (row == null) throw new ConflictException("Category hierarchy contains a missing parent");
            result.add(row);
            id = row.parentId();
        }
        return result;
    }

    private Map<Long, CategoryReadRepository.Row> index(List<CategoryReadRepository.Row> rows) {
        Map<Long, CategoryReadRepository.Row> result = new HashMap<>();
        rows.forEach(row -> result.put(row.id(), row));
        return result;
    }

    private Map<Long, List<Long>> children(List<CategoryReadRepository.Row> rows) {
        Map<Long, List<Long>> result = new HashMap<>();
        for (var row : rows) {
            if (row.parentId() != null) result.computeIfAbsent(row.parentId(), key -> new ArrayList<>()).add(row.id());
        }
        return result;
    }

    private ConflictException cycle() { return new ConflictException("Category hierarchy contains a cycle or disconnected parent"); }
}
