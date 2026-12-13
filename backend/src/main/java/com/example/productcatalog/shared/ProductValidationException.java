package com.example.productcatalog.shared;
import java.util.Map;
public class ProductValidationException extends RuntimeException {
    private final Map<String, String> errors;
    public ProductValidationException(Map<String, String> errors) {
        super("Product validation failed");
        this.errors = Map.copyOf(errors);
    }
    public Map<String, String> getErrors() { return errors; }
}
