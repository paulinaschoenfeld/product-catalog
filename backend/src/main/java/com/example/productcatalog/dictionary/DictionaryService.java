package com.example.productcatalog.dictionary;

import com.example.productcatalog.shared.ConflictException;
import com.example.productcatalog.shared.ResourceNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;

@Service
public class DictionaryService {
    @Transactional(readOnly = true)
    public DictionaryValueResponse get(Long dictionaryId, Long valueId) {
        return values.find(dictionaryId, valueId)
                .orElseThrow(() -> new ResourceNotFoundException("Dictionary value does not exist in this dictionary"));
    }
    private final DictionaryRepository dictionaries;
    private final DictionaryValueQueries values;
    public DictionaryService(DictionaryRepository dictionaries, DictionaryValueQueries values) {
        this.dictionaries = dictionaries;
        this.values = values;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public DictionaryValuePage search(Long id, String search, int page, int size) {
        if (page < 0 || size < 1 || size > 100) throw new IllegalArgumentException("Page must be nonnegative and size between 1 and 100");
        requireDictionary(id);
        return values.search(id, search == null ? "" : search, page, size);
    }

    @Transactional
    public DictionaryValueResponse create(Long id, String value) {
        if (value == null) throw new IllegalArgumentException("Value must not be blank");
        String trimmed = values.trim(value);
        if (trimmed.isEmpty()) throw new IllegalArgumentException("Value must not be blank");
        requireDictionary(id);
        var inserted = values.insert(id, trimmed);
        if (inserted.isEmpty()) throw new ConflictException("Dictionary value already exists");
        return inserted.getFirst();
    }

    private void requireDictionary(Long id) {
        if (!dictionaries.existsById(id)) throw new ResourceNotFoundException("Dictionary " + id + " does not exist");
    }
}
