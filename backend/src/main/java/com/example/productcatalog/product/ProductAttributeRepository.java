package com.example.productcatalog.product;

import org.springframework.data.jpa.repository.JpaRepository;

public interface ProductAttributeRepository extends JpaRepository<ProductAttribute, Long> {
    @org.springframework.data.jpa.repository.Query("""
            select v from ProductAttribute v join fetch v.attribute
            left join fetch v.dictionaryValue
            where v.product.ean = :ean order by v.attribute.code, v.id
            """)
    java.util.List<ProductAttribute> findDetailsByProductEan(String ean);

    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.data.jpa.repository.Query("delete from ProductAttribute v where v.product.ean = :ean")
    void deleteValues(String ean);
}

