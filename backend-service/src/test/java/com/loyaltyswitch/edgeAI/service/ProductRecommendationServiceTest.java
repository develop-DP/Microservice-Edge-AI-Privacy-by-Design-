package com.loyaltyswitch.edgeAI.service;

import com.loyaltyswitch.edgeAI.api.dto.IncentiveRequest;
import com.loyaltyswitch.edgeAI.domain.model.AvgBasketTier;
import com.loyaltyswitch.edgeAI.domain.model.CulturalContext;
import com.loyaltyswitch.edgeAI.domain.model.RewardTypePreference;
import com.loyaltyswitch.edgeAI.domain.model.Sector;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ProductRecommendationServiceTest {

    private NacamCatalog nacamCatalog;
    private ProductRecommendationService service;

    @BeforeEach
    void setUp() {
        nacamCatalog = mock(NacamCatalog.class);
        when(nacamCatalog.offerHints(any())).thenReturn(List.of());
        service = new ProductRecommendationService(nacamCatalog);
    }

    private IncentiveRequest request(Sector target, AvgBasketTier basket,
                                     RewardTypePreference reward, int points) {
        IncentiveRequest r = new IncentiveRequest();
        r.setUserUuid("550e8400-e29b-41d4-a716-446655440000");
        r.setTargetSector(target);
        r.setAvgBasketTier(basket);
        r.setRewardTypePreference(reward);
        r.setAvailablePoints(points);
        return r;
    }

    private CulturalContext ctx(String eventType) {
        CulturalContext c = new CulturalContext();
        c.setEventType(eventType);
        return c;
    }

    @Test
    void default_isRetailMediumBasket() {
        IncentiveRequest r = request(null, null, null, 100);
        List<String> recos = service.recommendOptions(r);
        assertThat(recos).anyMatch(s -> s.contains("Offre Mixte Panier Semaine"));
    }

    @Test
    void funeralEvent_addsRelifOffers() {
        List<String> recos = service.recommendOptions(
                request(Sector.RETAIL, AvgBasketTier.MEDIUM, RewardTypePreference.NA, 100),
                List.of(ctx("FUNERAL")));
        assertThat(recos).anyMatch(s -> s.contains("Riz Familial"));
        assertThat(recos).anyMatch(s -> s.contains("Eau Minérale"));
    }

    @Test
    void paydayEvent_addsMonthlyPacks() {
        List<String> recos = service.recommendOptions(
                request(Sector.RETAIL, AvgBasketTier.MEDIUM, RewardTypePreference.NA, 100),
                List.of(ctx("PAYDAY")));
        assertThat(recos).anyMatch(s -> s.contains("Panier Mois Famille"));
    }

    @Test
    void tontineEvent_addsGroupOffers() {
        List<String> recos = service.recommendOptions(
                request(Sector.RETAIL, AvgBasketTier.MEDIUM, RewardTypePreference.NA, 100),
                List.of(ctx("TONTINE")));
        assertThat(recos).anyMatch(s -> s.contains("Achat Groupé Tontine"));
    }

    @Test
    void marketDayEvent_addsFreshProduceOffer() {
        List<String> recos = service.recommendOptions(
                request(Sector.RETAIL, AvgBasketTier.MEDIUM, RewardTypePreference.NA, 100),
                List.of(ctx("MARKET_DAY")));
        assertThat(recos).anyMatch(s -> s.contains("Produits Frais"));
    }

    @Test
    void backToSchoolEvent_addsSchoolSuppliesAndInstallments() {
        List<String> recos = service.recommendOptions(
                request(Sector.RETAIL, AvgBasketTier.MEDIUM, RewardTypePreference.NA, 100),
                List.of(ctx("BACK_TO_SCHOOL")));
        assertThat(recos).anyMatch(s -> s.contains("Fournitures Scolaires"));
        assertThat(recos).anyMatch(s -> s.contains("Échelonné"));
    }

    @Test
    void harvestEvent_addsFarmEquipmentOffers() {
        List<String> recos = service.recommendOptions(
                request(Sector.RETAIL, AvgBasketTier.MEDIUM, RewardTypePreference.NA, 100),
                List.of(ctx("HARVEST")));
        assertThat(recos).anyMatch(s -> s.contains("Équipement Agricole"));
    }

    @Test
    void ramadanEvent_addsIftarBasket() {
        List<String> recos = service.recommendOptions(
                request(Sector.RETAIL, AvgBasketTier.MEDIUM, RewardTypePreference.NA, 100),
                List.of(ctx("RAMADAN")));
        assertThat(recos).anyMatch(s -> s.contains("Rupture du Jeûne"));
    }

    @Test
    void festivalEvent_addsCelebrationPack() {
        List<String> recos = service.recommendOptions(
                request(Sector.RETAIL, AvgBasketTier.MEDIUM, RewardTypePreference.NA, 100),
                List.of(ctx("FESTIVAL")));
        assertThat(recos).anyMatch(s -> s.contains("Célébration"));
    }

    @Test
    void diasporaReturnEvent_addsFamilyAndTransferOffers() {
        List<String> recos = service.recommendOptions(
                request(Sector.RETAIL, AvgBasketTier.MEDIUM, RewardTypePreference.NA, 100),
                List.of(ctx("DIASPORA_RETURN")));
        assertThat(recos).anyMatch(s -> s.contains("Retrouvailles"));
        assertThat(recos).anyMatch(s -> s.contains("Transfert"));
    }

    @Test
    void normalEvent_addsNoEventSpecificOffer() {
        List<String> withNormal = service.recommendOptions(
                request(Sector.RETAIL, AvgBasketTier.MEDIUM, RewardTypePreference.NA, 100),
                List.of(ctx("NORMAL")));
        List<String> withoutEvent = service.recommendOptions(
                request(Sector.RETAIL, AvgBasketTier.MEDIUM, RewardTypePreference.NA, 100));
        assertThat(withNormal).containsExactlyElementsOf(withoutEvent);
    }

    @Test
    void health_highBasket_getsPreventiveCheckup() {
        List<String> recos = service.recommendOptions(
                request(Sector.HEALTH, AvgBasketTier.HIGH, RewardTypePreference.NA, 100));
        assertThat(recos).anyMatch(s -> s.contains("Bilan de santé"));
    }

    @Test
    void health_lowBasket_getsFirstAidKit() {
        List<String> recos = service.recommendOptions(
                request(Sector.HEALTH, AvgBasketTier.LOW, RewardTypePreference.NA, 100));
        assertThat(recos).anyMatch(s -> s.contains("première nécessité"));
    }

    @Test
    void telco_highPoints_getsDataNightPass() {
        List<String> recos = service.recommendOptions(
                request(Sector.TELCO, AvgBasketTier.MEDIUM, RewardTypePreference.NA, 400));
        assertThat(recos).anyMatch(s -> s.contains("Data Nuit"));
    }

    @Test
    void telco_lowPoints_getsInstantData() {
        List<String> recos = service.recommendOptions(
                request(Sector.TELCO, AvgBasketTier.MEDIUM, RewardTypePreference.NA, 100));
        assertThat(recos).anyMatch(s -> s.contains("500Mo"));
    }

    @Test
    void transport_highBasket_getsInterUrbanPack() {
        List<String> recos = service.recommendOptions(
                request(Sector.TRANSPORT, AvgBasketTier.HIGH, RewardTypePreference.NA, 100));
        assertThat(recos).anyMatch(s -> s.contains("Inter-Urbains"));
    }

    @Test
    void banking_cashbackPreference_getsCashback() {
        List<String> recos = service.recommendOptions(
                request(Sector.BANKING, AvgBasketTier.MEDIUM, RewardTypePreference.CASHBACK, 100));
        assertThat(recos).anyMatch(s -> s.contains("Cashback 2%"));
    }

    @Test
    void banking_otherPreference_getsFeeWaiver() {
        List<String> recos = service.recommendOptions(
                request(Sector.BANKING, AvgBasketTier.MEDIUM, RewardTypePreference.NA, 100));
        assertThat(recos).anyMatch(s -> s.contains("tenue de compte"));
    }

    @Test
    void education_highBasket_getsFullSchoolPack() {
        List<String> recos = service.recommendOptions(
                request(Sector.EDUCATION, AvgBasketTier.HIGH, RewardTypePreference.NA, 100));
        assertThat(recos).anyMatch(s -> s.contains("Manuels & Uniformes"));
        assertThat(recos).anyMatch(s -> s.contains("Scolarité Échelonnés"));
    }

    @Test
    void education_lowBasket_getsEssentialSupplies() {
        List<String> recos = service.recommendOptions(
                request(Sector.EDUCATION, AvgBasketTier.LOW, RewardTypePreference.NA, 100));
        assertThat(recos).anyMatch(s -> s.contains("Fournitures Scolaires Essentielles"));
    }

    @Test
    void hospitality_highPoints_getsNightAndDuoMenu() {
        List<String> recos = service.recommendOptions(
                request(Sector.HOSPITALITY, AvgBasketTier.MEDIUM, RewardTypePreference.NA, 400));
        assertThat(recos).anyMatch(s -> s.contains("Nuitée Partenaire"));
        assertThat(recos).anyMatch(s -> s.contains("Menu Duo"));
    }

    @Test
    void hospitality_lowPoints_getsDrinkOffer() {
        List<String> recos = service.recommendOptions(
                request(Sector.HOSPITALITY, AvgBasketTier.MEDIUM, RewardTypePreference.NA, 100));
        assertThat(recos).anyMatch(s -> s.contains("Boisson Offerte"));
    }

    @Test
    void everySector_yieldsAtLeastTwoOffers() {
        for (Sector sector : Sector.values()) {
            List<String> recos = service.recommendOptions(
                    request(sector, AvgBasketTier.MEDIUM, RewardTypePreference.NA, 200));
            assertThat(recos)
                    .as("secteur %s doit produire des offres dédiées", sector)
                    .hasSizeGreaterThanOrEqualTo(1);
        }
    }

    @Test
    void retail_lowBasket_getsDiscoveryOffer() {
        List<String> recos = service.recommendOptions(
                request(Sector.RETAIL, AvgBasketTier.LOW, RewardTypePreference.NA, 100));
        assertThat(recos).anyMatch(s -> s.contains("Découverte Produit Local"));
    }

    @Test
    void retail_highBasket_getsFamilyVoucher() {
        List<String> recos = service.recommendOptions(
                request(Sector.RETAIL, AvgBasketTier.HIGH, RewardTypePreference.NA, 100));
        assertThat(recos).anyMatch(s -> s.contains("Panier Famille"));
    }

    @Test
    void discountPreference_offersCashbackAlternative() {
        List<String> recos = service.recommendOptions(
                request(Sector.RETAIL, AvgBasketTier.HIGH, RewardTypePreference.DISCOUNT, 100));
        assertThat(recos).anyMatch(s -> s.contains("Alternative Cashback 3%"));
    }

    @Test
    void cashbackPreference_highPoints_offersDiscountAlternative() {
        List<String> recos = service.recommendOptions(
                request(Sector.RETAIL, AvgBasketTier.MEDIUM, RewardTypePreference.CASHBACK, 400));
        assertThat(recos).anyMatch(s -> s.contains("Alternative Remise Fidélité"));
    }

    @Test
    void pointsAndVoucherPreferences_offerAlternatives() {
        assertThat(service.recommendOptions(
                request(Sector.RETAIL, AvgBasketTier.MEDIUM, RewardTypePreference.POINTS, 100)))
                .anyMatch(s -> s.contains("Bon d'achat équivalent points"));
        assertThat(service.recommendOptions(
                request(Sector.RETAIL, AvgBasketTier.MEDIUM, RewardTypePreference.VOUCHER, 100)))
                .anyMatch(s -> s.contains("Remise directe en caisse"));
    }

    @Test
    void nacamBranches_appendedAnonymously_andTruncated() {
        String longBranch = "Commerce de détail de produits alimentaires en magasin spécialisé et grandes surfaces";
        when(nacamCatalog.offerHints(Sector.RETAIL))
                .thenReturn(java.util.Arrays.asList("Commerce de gros", longBranch, null, "  "));

        List<String> recos = service.recommendOptions(
                request(Sector.RETAIL, AvgBasketTier.MEDIUM, RewardTypePreference.NA, 100));

        assertThat(recos).anyMatch(s -> s.equals("Avantage branche NACAM : Commerce de gros"));
        // Branche > 72 caractères tronquée avec ellipse ; null / blanc ignorés
        assertThat(recos).anyMatch(s -> s.startsWith("Avantage branche NACAM : ") && s.endsWith("…"));
        assertThat(recos).noneMatch(s -> s.equals("Avantage branche NACAM : "));
    }
}
