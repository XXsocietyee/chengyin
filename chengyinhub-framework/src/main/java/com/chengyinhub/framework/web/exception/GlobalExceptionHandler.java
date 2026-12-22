package com.chengyinhub.framework.web.exception;

import jakarta.servlet.http.HttpServletRequest;
import com.chengyinhub.common.utils.UserSafeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.BindException;
import com.fasterxml.jackson.databind.JsonMappingException;
import com.fasterxml.jackson.databind.exc.PropertyBindingException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingPathVariableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;
import com.chengyinhub.common.constant.HttpStatus;
import com.chengyinhub.common.core.domain.AjaxResult;
import com.chengyinhub.common.core.text.Convert;
import com.chengyinhub.common.exception.DemoModeException;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.common.utils.StringUtils;
import com.chengyinhub.common.utils.html.EscapeUtil;

/**
 * 全局异常处理器
 * 
 * @author ruoyi
 */
@RestControllerAdvice
public class GlobalExceptionHandler
{
    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private RuntimeFailureAlarmFilter runtimeFailureAlarm;

    /** 未预期的系统异常返回给用户的稳定文案(判据真源 = {@link UserSafeMessage},与自己 try/catch 的控制器共用)。 */
    private static final String GENERIC_SYSTEM_ERROR_MSG = UserSafeMessage.GENERIC;
    /** App 接口里链接参数(id)格式不对时给玩家的话(B31) */
    static final String INVALID_LINK_MSG = "链接无效";

    /** Missing routes/resources are expected 404s, not application failures. */
    @ExceptionHandler({NoHandlerFoundException.class, NoResourceFoundException.class})
    @ResponseStatus(org.springframework.http.HttpStatus.NOT_FOUND)
    public AjaxResult handleNotFound(Exception exception, HttpServletRequest request)
    {
        log.debug("请求路径不存在 method={}", request.getMethod());
        return AjaxResult.error(HttpStatus.NOT_FOUND, "请求路径不存在");
    }

    /**
     * 生效的上传限额(与 application.yml 的 spring.servlet.multipart 同源,只读不写)。
     * 默认值与 application.yml 一致,便于不经 Spring 直接构造(单测)时仍能给出真实限额。
     */
    @Value("${spring.servlet.multipart.max-file-size:10MB}")
    private String maxFileSize = "10MB";

    @Value("${spring.servlet.multipart.max-request-size:20MB}")
    private String maxRequestSize = "20MB";

    /**
     * 未知/未预期异常对用户的消息必须人话:业务方以 RuntimeException 抛出的中文短句保留,
     * 技术泄漏标记(类名/包路径/堆栈/SQL/URI)一律替换为稳定文案。null/空消息也走稳定文案。
     */
    private String userSafeMessage(String raw)
    {
        return UserSafeMessage.of(raw, GENERIC_SYSTEM_ERROR_MSG);
    }

    /**
     * 上传大小超限。
     *
     * <p>multipart 解析在进入 Controller 之前就按 {@code spring.servlet.multipart} 的
     * 单文件/总请求限额拦截,原异常(MaxUploadSizeExceededException,内含 Tomcat
     * SizeLimitExceededException)带技术细节,会被通用分支收敛成「系统繁忙」,用户无从处理。
     * 这里按**生效配置**给出可操作反馈:说明真正适用的限额与压缩/换文件路径,不建议无意义重试。
     * 限额与拦截本身保持不动。
     */
    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public AjaxResult handleMaxUploadSizeExceeded(MaxUploadSizeExceededException e, HttpServletRequest request)
    {
        log.error("请求地址'{}',上传文件超出大小限制.", request.getRequestURI(), e);
        return AjaxResult.error(HttpStatus.BAD_REQUEST,
                String.format("文件过大，请压缩或更换文件后上传（单个文件最大%s，单次请求最大%s）",
                        maxFileSize, maxRequestSize));
    }

    /**
     * multipart 请求体解析失败(大小超限之外的其它情形,如边界损坏/编码异常)。
     *
     * <p>{@link MaxUploadSizeExceededException} 是 {@link MultipartException} 的子类,由上面的
     * 专用分支按最具体匹配处理。这里**只兜底非大小超限**的 multipart 失败:给可操作的重试/换文件
     * 提示,既不冒充「文件过大」,也不把技术细节漏给用户。
     */
    @ExceptionHandler(MultipartException.class)
    public AjaxResult handleMultipartException(MultipartException e, HttpServletRequest request)
    {
        log.error("请求地址'{}',multipart 请求解析失败.", request.getRequestURI(), e);
        return AjaxResult.error(HttpStatus.BAD_REQUEST, "上传数据无法解析，请重试或更换文件");
    }

    /**
     * 权限校验异常
     */
    @ExceptionHandler(AccessDeniedException.class)
    public AjaxResult handleAccessDeniedException(AccessDeniedException e, HttpServletRequest request)
    {
        String requestURI = request.getRequestURI();
        log.error("请求地址'{}',权限校验失败'{}'", requestURI, e.getMessage());
        return AjaxResult.error(HttpStatus.FORBIDDEN, "没有权限，请联系管理员授权");
    }

    /**
     * 请求方式不支持
     */
    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public AjaxResult handleHttpRequestMethodNotSupported(HttpRequestMethodNotSupportedException e,
            HttpServletRequest request)
    {
        String requestURI = request.getRequestURI();
        log.error("请求地址'{}',不支持'{}'请求", requestURI, e.getMethod());
        return AjaxResult.error(userSafeMessage(e.getMessage()));
    }

    /**
     * r17 L23 / c7-P2-2:方法体之前就被挡下(限流 / Redis 不可用),可证明未执行。
     */
    @ExceptionHandler(com.chengyinhub.common.exception.RequestNotExecutedException.class)
    public AjaxResult handleRequestNotExecuted(com.chengyinhub.common.exception.RequestNotExecutedException e,
            HttpServletRequest request)
    {
        if (e.getCause() != null && runtimeFailureAlarm != null) runtimeFailureAlarm.systemFailure(e);
        log.warn("请求地址'{}'未执行: {}", request.getRequestURI(), e.getErrorCode());
        return AjaxResult.error(e.getCode(), UserSafeMessage.forPlayer(e.getMessage(), GENERIC_SYSTEM_ERROR_MSG))
                .put("errorCode", e.getErrorCode())
                .put("retryable", true)
                .put("intentNotExecuted", true);
    }

    /**
     * 业务异常
     */
    @ExceptionHandler(ServiceException.class)
    public AjaxResult handleServiceException(ServiceException e, HttpServletRequest request)
    {
        log.error(e.getMessage(), e);
        Integer code = e.getCode();
        String message = userSafeMessage(e.getMessage());
        if (e.getData() != null)
        {
            // 回执化冲突:除 code/msg 外把当前世界随包带回,客户端无需再拉一次。
            return StringUtils.isNotNull(code) ? new AjaxResult(code, message, e.getData())
                    : AjaxResult.error(message, e.getData());
        }
        return StringUtils.isNotNull(code) ? AjaxResult.error(code, message) : AjaxResult.error(message);
    }

    /**
     * 请求路径中缺少必需的路径变量
     */
    @ExceptionHandler(MissingPathVariableException.class)
    public AjaxResult handleMissingPathVariableException(MissingPathVariableException e, HttpServletRequest request)
    {
        String requestURI = request.getRequestURI();
        log.error("请求路径中缺少必需的路径变量'{}',发生系统异常.", requestURI, e);
        return AjaxResult.error(String.format("请求路径中缺少必需的路径变量[%s]", e.getVariableName()));
    }

    /**
     * 请求参数类型不匹配
     */
    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public AjaxResult handleMethodArgumentTypeMismatchException(MethodArgumentTypeMismatchException e, HttpServletRequest request)
    {
        String requestURI = request.getRequestURI();
        if (isAppApi(requestURI))
        {
            // 模拟器 Round 2 B31:小程序把 id=<script> / 空串 / 超出 Long 的链接参数原样回给玩家,
            // 玩家看到「请求参数类型不匹配，参数[id]…」。App 接口一律回「链接无效」,细节只进日志;后台(RuoYi UI)仍回原文。
            log.warn("请求参数类型不匹配'{}',参数[{}]", requestURI, e.getName());
            return AjaxResult.error(HttpStatus.BAD_REQUEST, INVALID_LINK_MSG);
        }
        String value = Convert.toStr(e.getValue());
        if (StringUtils.isNotEmpty(value))
        {
            value = EscapeUtil.clean(value);
        }
        log.error("请求参数类型不匹配'{}',发生系统异常.", requestURI, e);
        // 只暴露参数的简单类型名,不把 java.lang.Long 这类全限定类名直出给用户(终审 §12.3-3)
        String typeName = e.getRequiredType() == null ? "" : e.getRequiredType().getSimpleName();
        return AjaxResult.error(userSafeMessage(String.format("请求参数类型不匹配，参数[%s]要求类型为：'%s'，但输入值为：'%s'",
                e.getName(), typeName, value)));
    }

    /**
     * 请求体读不出来。App 接口里 id 字段(id / xxxId)写成非数字或超出 Long(B31:超长俱乐部 id)时回「链接无效」;
     * 其它读不出来的请求体照旧走通用分支。
     */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public AjaxResult handleHttpMessageNotReadable(HttpMessageNotReadableException e, HttpServletRequest request)
    {
        String requestURI = request.getRequestURI();
        if (isAppApi(requestURI) && malformedIdField(e))
        {
            log.warn("请求体 id 字段格式无效'{}':{}", requestURI, e.getMostSpecificCause().getClass().getSimpleName());
            return AjaxResult.error(HttpStatus.BAD_REQUEST, INVALID_LINK_MSG);
        }
        return handleRuntimeException(e, request);
    }

    private static boolean isAppApi(String requestURI)
    {
        return requestURI != null && requestURI.startsWith("/api/");
    }

    private static boolean malformedIdField(HttpMessageNotReadableException e)
    {
        for (Throwable t = e.getCause(); t != null; t = t.getCause())
        {
            // 多出来的字段(UnrecognizedPropertyException 等)不是「值写坏了」,不算链接无效
            if (t instanceof PropertyBindingException) return false;
            if (t instanceof JsonMappingException mapping && !mapping.getPath().isEmpty())
            {
                String field = mapping.getPath().get(mapping.getPath().size() - 1).getFieldName();
                return field != null && (field.equals("id") || field.endsWith("Id"));
            }
            if (t.getCause() == t) break;
        }
        return false;
    }

    /**
     * 拦截未知的运行时异常
     */
    @ExceptionHandler(RuntimeException.class)
    public AjaxResult handleRuntimeException(RuntimeException e, HttpServletRequest request)
    {
        if (runtimeFailureAlarm != null) runtimeFailureAlarm.systemFailure(e);
        String requestURI = request.getRequestURI();
        log.error("请求地址'{}',发生未知异常.", requestURI, e);
        return AjaxResult.error(UserSafeMessage.forPlayer(e.getMessage(), GENERIC_SYSTEM_ERROR_MSG));
    }

    /**
     * 系统异常
     */
    @ExceptionHandler(Exception.class)
    public AjaxResult handleException(Exception e, HttpServletRequest request)
    {
        if (runtimeFailureAlarm != null) runtimeFailureAlarm.systemFailure(e);
        String requestURI = request.getRequestURI();
        log.error("请求地址'{}',发生系统异常.", requestURI, e);
        return AjaxResult.error(UserSafeMessage.forPlayer(e.getMessage(), GENERIC_SYSTEM_ERROR_MSG));
    }

    /**
     * 自定义验证异常
     */
    @ExceptionHandler(BindException.class)
    public AjaxResult handleBindException(BindException e)
    {
        log.error(e.getMessage(), e);
        String message = e.getAllErrors().get(0).getDefaultMessage();
        // routes16 z22:参数校验失败发生在进入控制器方法之前,什么都不可能已提交 —— 回业务码 400,
        // 别用 500(客户端把 500 当「结果待确认」)。与 Spring DefaultHandlerExceptionResolver 对
        // MethodArgumentNotValidException / HandlerMethodValidationException 的默认 400 一致。
        return AjaxResult.error(HttpStatus.BAD_REQUEST, message);
    }

    /**
     * 自定义验证异常
     */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public Object handleMethodArgumentNotValidException(MethodArgumentNotValidException e)
    {
        log.error(e.getMessage(), e);
        String message = e.getBindingResult().getFieldError() != null
                ? e.getBindingResult().getFieldError().getDefaultMessage()
                : e.getBindingResult().getAllErrors().get(0).getDefaultMessage();
        return AjaxResult.error(HttpStatus.BAD_REQUEST, message);
    }

    /**
     * 演示模式异常
     */
    @ExceptionHandler(DemoModeException.class)
    public AjaxResult handleDemoModeException(DemoModeException e)
    {
        return AjaxResult.error("演示模式，不允许操作");
    }
}
