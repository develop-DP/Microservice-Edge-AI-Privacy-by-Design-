package com.loyaltyswitch.edgeAI.domain.repository;

import com.loyaltyswitch.edgeAI.domain.model.OutcomePersistenceDeadLetter;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OutcomePersistenceDeadLetterRepository extends JpaRepository<OutcomePersistenceDeadLetter, Long> {
}
