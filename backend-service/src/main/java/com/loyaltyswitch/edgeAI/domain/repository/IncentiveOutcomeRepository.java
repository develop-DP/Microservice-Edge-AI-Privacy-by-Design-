package com.loyaltyswitch.edgeAI.domain.repository;

import com.loyaltyswitch.edgeAI.domain.model.IncentiveOutcome;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;

public interface IncentiveOutcomeRepository extends JpaRepository<IncentiveOutcome, Long> {

    List<IncentiveOutcome> findByCreatedAtAfterOrderByCreatedAtAsc(Instant after);

    List<IncentiveOutcome> findTop5000ByOrderByCreatedAtDesc();
}
