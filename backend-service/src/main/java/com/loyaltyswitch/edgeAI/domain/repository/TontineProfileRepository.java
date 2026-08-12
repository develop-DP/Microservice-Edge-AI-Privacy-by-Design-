package com.loyaltyswitch.edgeAI.domain.repository;

import com.loyaltyswitch.edgeAI.domain.model.TontineProfile;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface TontineProfileRepository extends JpaRepository<TontineProfile, UUID> {
}
