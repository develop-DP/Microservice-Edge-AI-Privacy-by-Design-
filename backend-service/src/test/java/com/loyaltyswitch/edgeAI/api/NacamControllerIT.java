package com.loyaltyswitch.edgeAI.api;

import com.loyaltyswitch.edgeAI.api.dto.NacamSectionDto;
import com.loyaltyswitch.edgeAI.service.NacamCatalog;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Optional;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Slice MVC — pas de Docker. Couverture catalogue classpath = {@link com.loyaltyswitch.edgeAI.service.NacamCatalogTest}.
 */
@WebMvcTest(controllers = NacamController.class)
@AutoConfigureMockMvc(addFilters = false)
class NacamControllerIT {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private NacamCatalog catalog;

    @Test
    void list_returnsCatalogPayload() throws Exception {
        when(catalog.list()).thenReturn(List.of(
                new NacamSectionDto("G", "Commerce", "45-47", List.of("détail"), List.of("commerçant"), "RETAIL", null)
        ));

        mockMvc.perform(get("/api/v1/nacam"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("NACAM Rév.1 — INS Cameroun"))
                .andExpect(jsonPath("$.sections.length()").value(1))
                .andExpect(jsonPath("$.sections[0].section").value("G"))
                .andExpect(jsonPath("$.sections[0].edgeiaSector").value("RETAIL"));
    }

    @Test
    void get_knownSection_ok_unknown_404() throws Exception {
        when(catalog.bySection("Q")).thenReturn(Optional.of(
                new NacamSectionDto("Q", "Santé", "86-88", List.of(), List.of(), "HEALTH", null)
        ));
        when(catalog.bySection("ZZ")).thenReturn(Optional.empty());

        mockMvc.perform(get("/api/v1/nacam/Q"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.section").value("Q"))
                .andExpect(jsonPath("$.edgeiaSector").value("HEALTH"));

        mockMvc.perform(get("/api/v1/nacam/ZZ"))
                .andExpect(status().isNotFound());
    }
}
