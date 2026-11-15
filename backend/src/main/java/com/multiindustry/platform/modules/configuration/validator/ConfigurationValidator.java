package com.multiindustry.platform.modules.configuration.validator;

import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.modules.resource.domain.ResourceType;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Validator kiểm định tính toàn vẹn của bản cấu hình JSON trước khi cho phép kích hoạt ACTIVE.
 */
@Component
public class ConfigurationValidator {

    private static final String FSM_RULES = "fsmRules";
    private static final String EVENT = "event";
    private static final String RESOURCE_TYPES = "resourceTypes";
    private static final String SESSION = "SESSION";
    private static final String ORDER = "ORDER";
    private static final String RESOURCE = "RESOURCE";
    private static final String AVAILABLE = "AVAILABLE";
    private static final String OCCUPIED = "OCCUPIED";
    private static final String END_SESSION = "END_SESSION";
    private static final String CANCEL_SESSION = "CANCEL_SESSION";
    private record Transition(String group, String from, String to) { }
    private static final Map<String, Transition> ALLOWED = Map.ofEntries(
            Map.entry(END_SESSION, new Transition(SESSION, "ACTIVE", "COMPLETED")),
            Map.entry(CANCEL_SESSION, new Transition(SESSION, "ACTIVE", "CANCELLED")),
            Map.entry("MODIFY_ITEMS", new Transition(ORDER, "OPEN", "OPEN")),
            Map.entry("CHECKOUT_REQUEST", new Transition(ORDER, "OPEN", "PENDING_PAYMENT")),
            Map.entry("PAYMENT_SUCCESS", new Transition(ORDER, "PENDING_PAYMENT", "COMPLETED")),
            Map.entry("CANCEL_ORDER", new Transition(ORDER, "OPEN", "CANCELLED")),
            Map.entry("START_SESSION", new Transition(RESOURCE, AVAILABLE, OCCUPIED)),
            Map.entry("ASSIGN_ORDER", new Transition(RESOURCE, AVAILABLE, OCCUPIED)),
            Map.entry("RELEASE_RESOURCE", new Transition(RESOURCE, OCCUPIED, AVAILABLE)),
            Map.entry("SET_MAINTENANCE", new Transition(RESOURCE, AVAILABLE, "MAINTENANCE")),
            Map.entry("SET_AVAILABLE", new Transition(RESOURCE, "MAINTENANCE", AVAILABLE)),
            Map.entry("RESERVE_RESOURCE", new Transition(RESOURCE, AVAILABLE, "RESERVED")),
            Map.entry("CANCEL_RESERVATION", new Transition(RESOURCE, "RESERVED", AVAILABLE)));
    private final JsonMapper json = JsonMapper.builder().build();

    public void validate(String schemaJson) {
        JsonNode root;
        try { root = json.readTree(schemaJson); }
        catch (RuntimeException _) { throw invalid(); }
        if (root == null || !root.isObject() || !root.path("enabledModules").path("moduleSessions").isBoolean()
                || !root.path(RESOURCE_TYPES).isArray() || !root.path(FSM_RULES).isArray()) throw invalid();
        boolean sessions = root.path("enabledModules").path("moduleSessions").asBoolean();
        validateResources(root.path(RESOURCE_TYPES), sessions);
        validateRules(root.path(FSM_RULES), sessions);
    }

    public void validateIndustry(String schemaJson, ResourceType allowedType) {
        validate(schemaJson);
        for (JsonNode resource : json.readTree(schemaJson).path(RESOURCE_TYPES)) {
            if (!allowedType.name().equals(resource.path("code").asText())) {
                throw new BusinessRuleException("Cấu hình có loại bàn/phòng không phù hợp ngành doanh nghiệp");
            }
        }
    }

    private void validateResources(JsonNode resources, boolean sessions) {
        boolean hasSessionResource = false;
        Set<String> codes = new HashSet<>();
        for (JsonNode resource : resources) {
            String code = resource.path("code").asText();
            if (!Set.of("TABLE_FNB", "TABLE_BILLIARDS", "ROOM_KARAOKE").contains(code)
                    || !codes.add(code) || !resource.path("supportsSession").isBoolean()) throw invalid();
            boolean supports = resource.path("supportsSession").asBoolean();
            if (supports != !code.equals("TABLE_FNB")) throw invalid();
            if (supports) {
                try { java.util.UUID.fromString(resource.path("defaultPricingPolicyId").asText()); }
                catch (IllegalArgumentException _) { throw invalid(); }
            }
            hasSessionResource |= supports;
        }
        if (sessions != hasSessionResource) throw invalid();
    }

    private void validateRules(JsonNode rules, boolean sessions) {
        Set<String> events = new HashSet<>();
        for (JsonNode rule : rules) {
            String event = rule.path(EVENT).asText();
            Transition transition = ALLOWED.get(event);
            if (transition == null || !rule.isObject() || rule.size() != 3 || !rule.path("from").asText().equals(transition.from())
                    || !rule.path("to").asText().equals(transition.to()) || !events.add(event)) throw invalid();
        }
        validateRequiredRules(events, sessions);
    }

    private static void validateRequiredRules(Set<String> events, boolean sessions) {
        if (sessions && !events.contains(END_SESSION) || !sessions && events.contains(END_SESSION)
                || !sessions && events.contains(CANCEL_SESSION)) throw invalid();
        if (hasGroup(events, ORDER) && (!events.contains("MODIFY_ITEMS") || !events.contains("CHECKOUT_REQUEST") || !events.contains("PAYMENT_SUCCESS")
                || events.contains(CANCEL_SESSION) && !events.contains("CANCEL_ORDER"))) throw invalid();
        if (hasGroup(events, RESOURCE) && (!events.contains("START_SESSION") || !events.contains("ASSIGN_ORDER")
                || !events.contains("RELEASE_RESOURCE") || !events.contains("SET_AVAILABLE")
                || !events.contains("CANCEL_RESERVATION"))) throw invalid();
    }

    public boolean permits(String schemaJson, String event) {
        if (schemaJson == null) return true;
        Transition target = ALLOWED.get(event);
        if (target == null) return false;
        boolean groupPresent = false;
        for (JsonNode rule : json.readTree(schemaJson).path(FSM_RULES)) {
            if (event.equals(rule.path(EVENT).asText())) return true;
            Transition other = ALLOWED.get(rule.path(EVENT).asText());
            if (other != null && target.group().equals(other.group())) groupPresent = true;
        }
        return !groupPresent && !target.group().equals(SESSION);
    }

    private static boolean hasGroup(Set<String> events, String group) {
        return events.stream().anyMatch(event -> group.equals(ALLOWED.get(event).group()));
    }

    private static BusinessRuleException invalid() {
        return new BusinessRuleException("Cấu hình hoặc quy tắc FSM không hợp lệ");
    }
}
