package com.example.productcatalog.bulk;
import java.util.List;
public record BulkUpdateResponse(long total, long updated, long skipped, long failed, List<Problem> problems) {
    public enum Reason { NOT_FOUND, NOT_APPLICABLE, VALIDATION, VERSION_CONFLICT, WRITE_ERROR }
    public record Problem(Reason reason, long count, List<String> examples) {}
}
