package com.loyaltyswitch.edgeAI.domain.repository;

import com.loyaltyswitch.edgeAI.domain.model.IncentivePreset;
import org.springframework.data.jpa.repository.JpaRepository;

public interface IncentivePresetRepository extends JpaRepository<IncentivePreset, Long> {
}
