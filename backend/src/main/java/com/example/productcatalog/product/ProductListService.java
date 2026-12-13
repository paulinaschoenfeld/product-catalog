package com.example.productcatalog.product;

import com.example.productcatalog.category.CategoryService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class ProductListService {
    private final ProductListRepository repository;
    private final CategoryService categories;
    private final ProductFilterResolver filters;

    public ProductListService(ProductListRepository repository, CategoryService categories,
                              ProductFilterResolver filters) {
        this.repository = repository;
        this.categories = categories;
        this.filters = filters;
    }

    public ProductPage list(ProductFilter filter, String sort, String direction, int page, int size) {
        if (page < 0 || size < 1 || size > 100) throw new IllegalArgumentException("Page must be nonnegative and size between 1 and 100");
        if (!List.of("name", "updatedAt").contains(sort)) throw new IllegalArgumentException("Sort must be name or updatedAt");
        if (!List.of("asc", "desc").contains(direction)) throw new IllegalArgumentException("Direction must be asc or desc");
        ProductPredicate predicate = filters.resolve(filter);
        long total = repository.count(predicate);
        var rows = repository.page(predicate, sort, direction, page, size);
        if (rows.isEmpty()) return new ProductPage(List.of(), page, size, total, (total + size - 1) / size);
        var paths = categories.getPaths(rows.stream().map(ProductListRepository.Row::categoryId).collect(Collectors.toSet()));
        var completeness = repository.completeness(rows.stream().map(ProductListRepository.Row::ean).toList());
        List<ProductListItem> content = rows.stream().map(row -> {
            var complete = completeness.get(row.ean());
            return new ProductListItem(row.ean(), row.name(), row.categoryId(), paths.get(row.categoryId()),
                    row.status(), row.updatedAt(), complete.required(), complete.populated());
        }).toList();
        return new ProductPage(content, page, size, total, (total + size - 1) / size);
    }

}
