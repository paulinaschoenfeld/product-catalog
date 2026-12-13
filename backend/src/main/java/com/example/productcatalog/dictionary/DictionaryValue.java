package com.example.productcatalog.dictionary;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "dictionary_value")
public class DictionaryValue {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "dictionary_id", nullable = false)
    private Dictionary dictionary;
    @Column(nullable = false, columnDefinition = "text")
    private String value;

    protected DictionaryValue() {}
    public DictionaryValue(Dictionary dictionary, String value) {
        this.dictionary = dictionary;
        this.value = value;
    }
    public Long getId() {
        return id;
    }
    public Dictionary getDictionary() {
        return dictionary;
    }
    public String getValue() {
        return value;
    }

}

