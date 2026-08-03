package com.loyaltyswitch.edgeAI.domain.repository;

import com.loyaltyswitch.edgeAI.domain.model.DeferredDispatch;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface DeferredDispatchRepository extends JpaRepository<DeferredDispatch, Long> {

    @Query("""
            SELECT d FROM DeferredDispatch d
            WHERE d.status = 'PENDING' AND d.notBefore <= :now
            ORDER BY d.notBefore ASC
            """)
    List<DeferredDispatch> findDue(@Param("now") Instant now);
}
