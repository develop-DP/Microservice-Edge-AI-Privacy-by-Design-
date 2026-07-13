package com.loyaltyswitch.edgeAI.domain.repository;

import com.loyaltyswitch.edgeAI.domain.model.CulturalContext;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface CulturalContextRepository extends JpaRepository<CulturalContext, Long> {

    @Query("""
            SELECT c FROM CulturalContext c
            WHERE :date BETWEEN c.startDate AND c.endDate
            AND c.region IN (:region, 'CM')
            ORDER BY c.startDate ASC
            """)
    List<CulturalContext> findActiveEvents(@Param("date") LocalDate date,
                                           @Param("region") String region);
}
