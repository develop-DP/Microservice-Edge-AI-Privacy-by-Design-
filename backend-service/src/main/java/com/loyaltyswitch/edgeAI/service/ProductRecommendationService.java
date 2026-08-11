package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.api.dto.IncentiveRequest;
import com.loyaltyswitch.edgeAI.domain.model.AvgBasketTier;
import com.loyaltyswitch.edgeAI.domain.model.RewardTypePreference;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

/**
 * Recommandation Zero-PII : catégories anonymes (secteur, panier, reward, points).
 * Aucune donnée nominative de panier brut n'est injectée.
 */
@Service
@RequiredArgsConstructor
public class ProductRecommendationService {

    private final NacamCatalog nacamCatalog;

    /**
     * Suggestions d'offres équivalentes / complémentaires selon budget et préférences.
     */
    public List<String> recommendOptions(IncentiveRequest request) {
        return recommendOptions(request, List.of());
    }

    public List<String> recommendOptions(IncentiveRequest request, List<com.loyaltyswitch.edgeAI.domain.model.CulturalContext> activeEvents) {
        List<String> recommendations = new ArrayList<>();
        String eventType = (activeEvents != null && !activeEvents.isEmpty())
                ? activeEvents.get(0).getEventType().toUpperCase()
                : "DEFAULT";

        // Recommandations basées sur l'événement socioculturel (ex: Deuil -> Riz/Boissons)
        switch (eventType) {
            case "FUNERAL", "DEUIL" -> {
                recommendations.add("Sac de Riz Familial (25kg) - Offre Événement (-15%)");
                recommendations.add("Pack Eau Minérale & Boissons Foyer (-20%)");
            }
            case "PAYDAY" -> {
                recommendations.add("Pack Récapitulation Panier Mois Famille");
                recommendations.add("Pass Télécom Mois & Data Illimitée");
            }
            case "TONTINE" -> {
                recommendations.add("Offre Équipement & Achat Groupé Tontine");
                recommendations.add("Bonus Épargne & Cagnottage Fidélité");
            }
            case "MARKET_DAY" -> {
                recommendations.add("Offre Spéciale Produits Frais & Épicerie du Jour");
            }
            case "BACK_TO_SCHOOL" -> {
                recommendations.add("Pack Fournitures Scolaires Rentrée (-20%)");
                recommendations.add("Facilité Paiement Échelonné Frais de Rentrée");
            }
            case "HARVEST" -> {
                recommendations.add("Offre Équipement Agricole & Stockage Récolte");
                recommendations.add("Bonus Fidélité Vente Récolte (points x2)");
            }
            case "RAMADAN" -> {
                recommendations.add("Panier Rupture du Jeûne Famille (-15%)");
                recommendations.add("Offre Épicerie Soirée & Dattes du Mois");
            }
            case "FESTIVAL" -> {
                recommendations.add("Pack Fête & Boissons Célébration (-15%)");
                recommendations.add("Bon Tenue de Fête chez Partenaire");
            }
            case "DIASPORA_RETURN" -> {
                recommendations.add("Offre Panier Retrouvailles Famille");
                recommendations.add("Bonus Transfert & Retrait Sans Frais");
            }
        }

        String sector = request.getTargetSector() == null
                ? "RETAIL"
                : request.getTargetSector().name().toUpperCase();
        AvgBasketTier basket = request.getAvgBasketTier() == null
                ? AvgBasketTier.MEDIUM
                : request.getAvgBasketTier();
        RewardTypePreference reward = request.getRewardTypePreference() == null
                ? RewardTypePreference.DISCOUNT
                : request.getRewardTypePreference();
        int points = request.getAvailablePoints();

        switch (sector) {
            case "HEALTH" -> {
                if (basket == AvgBasketTier.HIGH) {
                    recommendations.add("Bilan de santé préventif partiel (-25%)");
                    recommendations.add("Pack Vitamines & Compléments Foyer");
                } else {
                    recommendations.add("Trousse soins de première nécessité (-15%)");
                    recommendations.add("Consultation conseil pharmacie offerte");
                }
            }
            case "TELCO" -> {
                if (points >= 300) {
                    recommendations.add("Forfait Data Nuit & Week-end (3Go)");
                    recommendations.add("Pass Appel Illimité Flotte Familiale");
                } else {
                    recommendations.add("Pass Data 500Mo Instantané");
                    recommendations.add("Bonus SMS Inter-Réseaux");
                }
            }
            case "TRANSPORT" -> {
                if (basket == AvgBasketTier.HIGH) {
                    recommendations.add("Carnet 10 Trajets Inter-Urbains Remisé");
                } else {
                    recommendations.add("Ticket Trajet Urbain Offert");
                    recommendations.add("Recharge Carte Transport (-10%)");
                }
            }
            case "BANKING" -> {
                if (reward == RewardTypePreference.CASHBACK) {
                    recommendations.add("Remise Cashback 2% sur opérations courantes");
                } else {
                    recommendations.add("Exonération de tenue de compte mensuelle");
                }
            }
            case "EDUCATION" -> {
                if (basket == AvgBasketTier.HIGH) {
                    recommendations.add("Pack Rentrée Complet Manuels & Uniformes (-20%)");
                    recommendations.add("Facilité Frais de Scolarité Échelonnés");
                } else {
                    recommendations.add("Bon Fournitures Scolaires Essentielles (-15%)");
                    recommendations.add("Cahiers & Kit Écriture Offerts dès 3 articles");
                }
            }
            case "HOSPITALITY" -> {
                if (points >= 300) {
                    recommendations.add("Nuitée Partenaire (-25%) ou Surclassement");
                    recommendations.add("Menu Duo Restaurant Points x2");
                } else {
                    recommendations.add("Boisson Offerte dès un Plat Commandé");
                    recommendations.add("Réduction Petit-Déjeuner Maquis Partenaire");
                }
            }
            default -> {
                if (basket == AvgBasketTier.HIGH) {
                    recommendations.add("Bon d'achat Panier Famille chez partenaire");
                    recommendations.add("Remise Fidélité Spéciale 20%");
                } else if (basket == AvgBasketTier.LOW) {
                    recommendations.add("Offre Découverte Produit Local (-15%)");
                    recommendations.add("Réduction Immédiate en Caisse");
                } else {
                    recommendations.add("Offre Mixte Panier Semaine (-12%)");
                    recommendations.add("Bonus Points Fidélité Week-end");
                }
            }
        }

        // Offres complémentaires DISCOUNT ↔ CASHBACK (catégorie anonyme, Zero-PII)
        appendComplementaryReward(recommendations, reward, basket, points);
        appendNacamBranchOffers(recommendations, request.getTargetSector());
        return recommendations;
    }

    /** Branches NACAM (activités), jamais un métier nominatif. */
    private void appendNacamBranchOffers(List<String> out, com.loyaltyswitch.edgeAI.domain.model.Sector target) {
        for (String branch : nacamCatalog.offerHints(target)) {
            if (branch == null || branch.isBlank()) {
                continue;
            }
            String shortBranch = branch.length() > 72 ? branch.substring(0, 71) + "…" : branch;
            out.add("Avantage branche NACAM : " + shortBranch);
        }
    }

    private void appendComplementaryReward(List<String> out,
                                           RewardTypePreference reward,
                                           AvgBasketTier basket,
                                           int points) {
        if (reward == RewardTypePreference.DISCOUNT) {
            out.add(basket == AvgBasketTier.HIGH
                    ? "Alternative Cashback 3% sur prochain achat"
                    : "Alternative Cashback 1.5% immédiat");
        } else if (reward == RewardTypePreference.CASHBACK) {
            out.add(points >= 300
                    ? "Alternative Remise Fidélité -20% partenaire"
                    : "Alternative Remise Flash -10%");
        } else if (reward == RewardTypePreference.POINTS) {
            out.add("Alternative Bon d'achat équivalent points");
        } else if (reward == RewardTypePreference.VOUCHER) {
            out.add("Alternative Remise directe en caisse");
        }
    }
}
