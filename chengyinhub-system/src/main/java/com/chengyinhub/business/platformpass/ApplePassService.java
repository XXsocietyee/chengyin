package com.chengyinhub.business.platformpass;

import com.apple.itunes.storekit.model.InAppOwnershipType;
import com.apple.itunes.storekit.model.JWSTransactionDecodedPayload;
import com.apple.itunes.storekit.model.ResponseBodyV2DecodedPayload;
import com.apple.itunes.storekit.model.Type;
import com.chengyinhub.business.platformpass.mapper.PlatformPassMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;

import static com.chengyinhub.business.platformpass.PlatformPassService.PAID;
import static com.chengyinhub.business.platformpass.PlatformPassService.REFUNDED;
import static com.chengyinhub.business.platformpass.PlatformPassService.num;
import static com.chengyinhub.business.platformpass.PlatformPassService.row;
import static com.chengyinhub.business.platformpass.PlatformPassService.toDate;

/**
 * 经 Apple 内购卖通行证。契约：docs/api/apple-pass.md。
 *
 * <p>没有「先下单」：App 买完把 Apple 签名交易送来，验签通过即开通；Apple 的消息走同一条路。
 * 同一笔交易由 platform_pass_apple_transaction 的行锁串行，App 与消息谁先到结果都一样。
 *
 * <p>日志不写签名原文、账号码、手机号；未知异常只记类型，因为数据库异常的文本可能带参数值。
 */
@Service
public class ApplePassService {
    private static final Logger log = LoggerFactory.getLogger(ApplePassService.class);
    private static final String SANDBOX = "Sandbox";

    /** 已验签、与通行证规则无关的交易字段。 */
    private record Facts(String transactionId, String productId, UUID accountCode, String environment, Long purchasedAt,
                         long signedAt, boolean revoked, Long priceMilliunits, String currency, String storefront) {
        boolean sandbox() { return SANDBOX.equals(environment); }
    }

    /** 已验签的 Apple 消息；transaction 为空表示消息里没有交易。 */
    public record Message(String type, String uuid, JWSTransactionDecodedPayload transaction) { }

    private final PlatformPassService passes;
    private final PlatformPassMapper mapper;
    private final PlatformPassProperties.Apple config;
    private final ApplePassSignedData signed;
    private final TransactionTemplate tx;
    /**
     * 不留姓名和电话的开局（docs/api/contactless-start.md），与 RegistrationOrderCreateGateImpl 同一开关。
     * 关着时没有手机号的会员买了也开不了局，所以对任何人都不出售；交付、恢复、退款、已生效的通行证不看它。
     */
    @Value("${self-play.contactless.enabled:false}")
    private boolean contactlessStartEnabled;

    public ApplePassService(PlatformPassService passes, PlatformPassMapper mapper, PlatformPassProperties properties,
                            ApplePassSignedData signed, PlatformTransactionManager transactions) {
        this.passes = passes;
        this.mapper = mapper;
        this.config = properties.getApple();
        this.signed = signed;
        this.tx = new TransactionTemplate(transactions);
        // 不同会员同时首购时，可重复读的间隙锁会互相死锁；这里的串行全靠行锁，读已提交就够
        this.tx.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    // ------------------------------------------------------------------ 读

    /** GET /api/platform-pass 的 apple 字段。 */
    public Map<String, Object> offer(Long memberId, String storefront) {
        List<Map<String, Object>> products = new ArrayList<>();
        String reason = unavailableReason(memberId, storefront);
        if (reason == null) {
            for (Map.Entry<String, String> product : config.getProducts().entrySet()) {
                Map<String, Object> plan = blank(product.getValue()) ? null : row(mapper.selectPlanByCode(product.getKey()));
                if (plan == null) continue;
                Map<String, Object> view = new LinkedHashMap<>();
                view.put("planCode", product.getKey());
                view.put("productId", product.getValue());
                view.put("validDays", num(plan.get("valid_days")));
                products.add(view);
            }
            if (products.isEmpty()) reason = "APPLE_PRODUCTS_NOT_CONFIGURED";
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("available", reason == null);
        out.put("reasonCode", reason);
        out.put("appAccountToken", accountCode(memberId, reason == null));
        out.put("products", products);
        return out;
    }

    private String unavailableReason(Long memberId, String storefront) {
        if (!config.isEnabled()) return "APPLE_PASS_DISABLED";
        if (!contactlessStartEnabled) return "APPLE_PASS_NOT_OPEN";
        if (!config.isOpen() && (memberId == null || !listed(memberId))) return "APPLE_PASS_NOT_OPEN";
        if (!signed.isReady()) return "APPLE_NOT_CONFIGURED";
        if (storefront == null || !config.getStorefronts().contains(storefront.trim().toUpperCase(Locale.ROOT))) {
            return "APPLE_STOREFRONT_NOT_SUPPORTED";
        }
        return null;
    }

    /** 能买时才发码；不能买的地区只回已有的码，恢复购买要用它比对。 */
    private String accountCode(Long memberId, boolean issue) {
        if (memberId == null || memberId <= 0 || !config.isEnabled()) return null;
        String code = mapper.selectAppleAccountCode(memberId);
        if (code != null || !issue) return code;
        mapper.insertAppleAccountCode(memberId, UUID.randomUUID().toString());
        return mapper.selectAppleAccountCode(memberId);
    }

    /**
     * 账号码 → 会员，全系统唯一入口；查不到返回 null。
     * 账号合并时 AccountLinkService 把停用账号的码的 joined_member_id 指向保留账号，这里与所有调用方都不用管。
     */
    Long memberByAccountCode(UUID accountCode) {
        return accountCode == null ? null : mapper.selectMemberIdByAppleAccountCode(accountCode.toString());
    }

    // ------------------------------------------------------------------ App 送来的交易

    public Map<String, Object> deliver(long memberId, String signedTransaction) {
        if (!config.isEnabled()) throw PlatformPassException.unavailable("APPLE_PASS_DISABLED", "通行证暂未开放");
        return guarded(() -> {
            Facts facts = purchase(signed.transaction(signedTransaction));
            return tx.execute(s -> {
                Map<String, Object> state = lock(facts.transactionId());
                Map<String, Object> order = row(mapper.selectOrderByAppleTransaction(facts.transactionId()));
                if (order != null) {
                    if (num(order.get("member_id")) != memberId) throw otherAccount();
                } else {
                    if (facts.sandbox() && !listed(memberId)) {
                        throw new PlatformPassException("APPLE_SANDBOX_NOT_ALLOWED", 403, "测试购买不能在此账号使用");
                    }
                    // 没有账号码的交易归第一个送来的登录会员；有码就只认码
                    if (facts.accountCode() != null && !Long.valueOf(memberId).equals(memberByAccountCode(facts.accountCode()))) {
                        throw otherAccount();
                    }
                    order = grant(facts, memberId);
                }
                boolean revoked = facts.revoked() ? recordState(facts, state, true) : revoked(state);
                return view(settle(order, revoked));
            });
        });
    }

    // ------------------------------------------------------------------ Apple 的消息

    /** 退款消息在停售后也要处理，所以只看配置是否完整，不看售卖开关。 */
    public boolean isConfigured() { return config.hasCredentials(); }

    public Message open(String signedPayload) {
        ResponseBodyV2DecodedPayload payload = signed.notification(signedPayload);
        String inner = payload.getData() == null ? null : payload.getData().getSignedTransactionInfo();
        return new Message(payload.getRawNotificationType(), payload.getNotificationUUID(),
                blank(inner) ? null : signed.transaction(inner));
    }

    /** 是不是通行证的消息：看商品；商品已从配置撤下的，看这笔交易有没有通行证订单。 */
    public boolean owns(Message message) {
        JWSTransactionDecodedPayload transaction = message.transaction();
        return guarded(() -> transaction != null && (config.planCodeOf(transaction.getProductId()) != null
                || transaction.getTransactionId() != null
                && row(mapper.selectOrderByAppleTransaction(transaction.getTransactionId())) != null));
    }

    /** 每条消息一次；与它的效果同一事务，失败则都不留下，由 Apple 重发。 */
    public String apply(Message message) {
        String type = message.type();
        boolean charge = "ONE_TIME_CHARGE".equals(type);
        if (charge && !config.isEnabled()) throw PlatformPassException.unavailable("APPLE_PASS_DISABLED", "通行证暂未开放");
        return guarded(() -> {
            Facts facts = charge ? purchase(message.transaction()) : facts(message.transaction());
            String uuid = UUID.fromString(message.uuid()).toString();
            return tx.execute(s -> {
                if (mapper.insertAppleNotification(uuid, type, facts.transactionId(), facts.environment()) != 1) {
                    return "DUPLICATE";
                }
                Map<String, Object> state = lock(facts.transactionId());
                Map<String, Object> order = row(mapper.selectOrderByAppleTransaction(facts.transactionId()));
                String outcome = switch (type) {
                    case "ONE_TIME_CHARGE" -> charged(facts, order, state);
                    case "REFUND", "REVOKE" -> changed(facts, order, recordState(facts, state, true));
                    case "REFUND_REVERSED" -> changed(facts, order, recordState(facts, state, false));
                    default -> throw new IllegalStateException("未支持的 Apple 消息类型");
                };
                mapper.updateAppleNotificationOutcome(uuid, outcome);
                return outcome;
            });
        });
    }

    private String charged(Facts facts, Map<String, Object> order, Map<String, Object> state) {
        Map<String, Object> current = order;
        if (current == null) {
            Long owner = memberByAccountCode(facts.accountCode());
            if (owner == null) return "UNMATCHED"; // 重发也认不出；等本人登录后由 App 送来
            if (facts.sandbox() && !listed(owner)) return "SANDBOX_REFUSED";
            current = grant(facts, owner);
        }
        boolean revoked = facts.revoked() ? recordState(facts, state, true) : revoked(state);
        settle(current, revoked);
        return revoked ? "REVOKED" : "GRANTED";
    }

    /** 退款可以先于购买到达：先记在交易行上，之后送来的旧收据不会再开通。 */
    private String changed(Facts facts, Map<String, Object> order, boolean revoked) {
        if (order == null) return "RECORDED";
        settle(order, revoked);
        return revoked ? "REVOKED" : "RESTORED";
    }

    // ------------------------------------------------------------------ 内部（均在事务内）

    private Map<String, Object> lock(String transactionId) {
        mapper.insertAppleTransaction(transactionId);
        return mapper.lockAppleTransaction(transactionId);
    }

    /** 按 Apple 的签名时刻取最新事实：迟到的旧退款 / 旧撤回不改写更新的结论。返回最终是否已退。 */
    private boolean recordState(Facts facts, Map<String, Object> state, boolean revoked) {
        long last = num(state.get("state_signed_at"));
        if (facts.signedAt() < last || facts.signedAt() == last && !revoked) return revoked(state);
        mapper.updateAppleTransactionState(facts.transactionId(), revoked, facts.signedAt());
        return revoked;
    }

    private static boolean revoked(Map<String, Object> state) { return num(state.get("revoked")) == 1; }

    private Map<String, Object> grant(Facts facts, long memberId) {
        String planCode = config.planCodeOf(facts.productId());
        if (planCode == null) throw ApplePassSignedData.invalid();
        Map<String, Object> plan = row(mapper.selectPlanByCode(planCode));
        if (plan == null) throw new IllegalStateException("通行证套餐不存在");
        Date paidAt = new Date(facts.purchasedAt());
        Map<String, Object> order = new LinkedHashMap<>();
        order.put("order_no", PlatformPassService.newNo(PlatformPassService.ORDER_PREFIX));
        order.put("member_id", memberId);
        String requestId = "apple-" + PlatformPassService.sha256(facts.transactionId()).substring(0, 40);
        order.put("request_id", requestId);
        order.put("request_fingerprint", PlatformPassService.sha256("APPLE|" + facts.transactionId() + "|" + facts.productId()));
        order.put("plan_id", num(plan.get("id")));
        order.put("plan_code", planCode);
        order.put("valid_days", num(plan.get("valid_days")));
        order.put("paid_time", paidAt);
        order.put("coverage_snapshot", passes.coverageSnapshot());
        order.put("refund_terms_ref", "APPLE");
        order.put("apple_transaction_id", facts.transactionId());
        order.put("apple_product_id", facts.productId());
        order.put("apple_price_milliunits", facts.priceMilliunits());
        order.put("apple_currency", facts.currency());
        order.put("apple_storefront", facts.storefront());
        order.put("apple_environment", facts.environment());
        order.put("is_test", facts.sandbox() ? 1 : 0);
        if (mapper.insertAppleOrder(order) != 1) throw new IllegalStateException("通行证订单写入失败");
        passes.activate(order, new Date(), paidAt);
        log.info("[通行证] Apple 购买已开通 orderNo={} environment={}", order.get("order_no"), facts.environment());
        return row(mapper.selectOrderByAppleTransaction(facts.transactionId()));
    }

    /** 让订单与 Apple 的结论一致；已一致则不动。返回最新订单行。 */
    private Map<String, Object> settle(Map<String, Object> observed, boolean revoked) {
        Map<String, Object> order = row(mapper.selectOrderByIdForUpdate(num(observed.get("id"))));
        long status = num(order.get("status"));
        if (revoked && status == PAID) {
            passes.revokeApple(order, new Date());
            log.info("[通行证] Apple 退款已收回 orderNo={}", order.get("order_no"));
        } else if (!revoked && status == REFUNDED) {
            passes.restoreApple(order, new Date());
            log.info("[通行证] Apple 退款撤回已恢复 orderNo={}", order.get("order_no"));
        } else {
            return order;
        }
        return row(mapper.selectOrderByAppleTransaction((String) order.get("apple_transaction_id")));
    }

    private Map<String, Object> view(Map<String, Object> order) {
        Date now = new Date();
        Map<String, Object> membership = row(mapper.selectMembershipByOrder(num(order.get("id"))));
        Date validTo = toDate(membership.get("valid_to"));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("state", num(order.get("status")) != PAID ? "REVOKED" : validTo.after(now) ? "ACTIVE" : "EXPIRED");
        out.put("orderNo", order.get("order_no"));
        out.put("planCode", order.get("plan_code"));
        out.put("validFrom", toDate(membership.get("valid_from")));
        out.put("validTo", validTo);
        out.put("holding", passes.holding(num(order.get("member_id")), now));
        return out;
    }

    private boolean listed(long memberId) { return config.getSandboxMemberIds().contains(memberId); }

    /** 退款类消息只需要认得出是哪笔交易。 */
    private static Facts facts(JWSTransactionDecodedPayload t) {
        if (t == null || t.getTransactionId() == null || !t.getTransactionId().matches("[0-9]{1,64}")
                || t.getEnvironment() == null || t.getSignedDate() == null) {
            throw ApplePassSignedData.invalid();
        }
        return new Facts(t.getTransactionId(), t.getProductId(), t.getAppAccountToken(), t.getEnvironment().getValue(),
                t.getPurchaseDate(), t.getSignedDate(), t.getRevocationDate() != null, t.getPrice(),
                matching(t.getCurrency(), "[A-Z]{3}"), matching(t.getStorefront(), "[A-Z]{3}"));
    }

    /** 价格与店面只记录，不作为拒绝理由：钱已经付给 Apple。 */
    private static Facts purchase(JWSTransactionDecodedPayload t) {
        Facts facts = facts(t);
        if (t.getType() != Type.NON_RENEWING_SUBSCRIPTION || t.getInAppOwnershipType() != InAppOwnershipType.PURCHASED
                || t.getQuantity() != null && t.getQuantity() != 1
                || facts.purchasedAt() == null || facts.purchasedAt() <= 0) {
            throw ApplePassSignedData.invalid();
        }
        return facts;
    }

    private static String matching(String value, String pattern) {
        return value != null && value.matches(pattern) ? value : null;
    }

    private static PlatformPassException otherAccount() {
        return PlatformPassException.conflict("APPLE_PASS_OTHER_ACCOUNT", "这笔购买属于另一个城瘾账号");
    }

    private static <T> T guarded(Supplier<T> action) {
        try {
            return action.get();
        } catch (PlatformPassException refusal) {
            throw refusal;
        } catch (RuntimeException e) {
            log.error("[通行证] Apple 购买处理失败，等待重试 type={}", e.getClass().getSimpleName());
            throw ApplePassSignedData.temporary();
        }
    }

    private static boolean blank(String value) { return value == null || value.isBlank(); }
}
