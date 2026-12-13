package com.example.productcatalog.bulk;

import com.example.productcatalog.product.ProductFilter;
import com.example.productcatalog.product.ProductValueInput;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;

public record BulkUpdateRequest(@NotNull SelectionMode mode, List<String> eans, ProductFilter filter,
        @NotBlank String attributeCode,
        @NotEmpty @Size(max = 1000) List<@NotNull @Valid ProductValueInput> values) {
    public enum SelectionMode { EXPLICIT, FILTERED }
}
