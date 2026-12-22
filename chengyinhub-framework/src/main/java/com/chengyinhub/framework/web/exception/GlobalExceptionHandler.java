package com.chengyinhub.framework.web.exception;

import jakarta.servlet.http.HttpServletRequest;
import com.chengyinhub.common.utils.UserSafeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.validation.BindException;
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
import com.chengyinhub.common.core.domain.ErrorEnvelope;
import com.chengyinhub.common.exception.ErrorCode;
import com.chengyinhub.common.exception.UpstreamFailures;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MissingServletRequestParameterException;
import com.chengyinhub.common.core.text.Convert;
import com.chengyinhub.common.exception.DemoModeException;
import com.chengyinhub.common.exception.ServiceException;
import com.chengyinhub.common.utils.StringUtils;
import com.chengyinhub.common.utils.html.EscapeUtil;

/**
 * 全局异常处理器
 *
 * <p>K4-1224:每个分支都产出统一错误信封(见 {@link ErrorEnvelope}):既有 code/msg/data 原值不变,
 * 只追加 errorCode / message / requestId(校验失败再加 fields,可重试的加 retryable)。</p>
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

    /** Missing routes/resources are expected 404s, not application failures. */
    @ExceptionHandler({NoHandlerFoundException.class, NoResourceFoundException.class})
    @ResponseStatus(org.springframework.http.HttpStatus.NOT_FOUND)
    public AjaxResult handleNotFound(Exception exception, HttpServletRequest request)
    {
        log.debug("请求路径不存在 method={}", request.getMethod());
        return ErrorEnvelope.decorate(AjaxResult.error(HttpStatus.NOT_FOUND, "请求路径不存在"), ErrorCode.NOT_FOUND);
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
        return ErrorEnvelope.decorate(AjaxResult.error(HttpStatus.BAD_REQUEST,
                String.format("文件过大，请压缩或更换文件后上传（单个文件最大%s，单次请求最大%s）",
                        maxFileSize, maxRequestSize)), ErrorCode.VALIDATION_FAILED);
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
        return ErrorEnvelope.decorate(AjaxResult.error(HttpStatus.BAD_REQUEST, "上传数据无法解析，请重试或更换文件"), ErrorCode.VALIDATION_FAILED);
    }

    /**
     * 权限校验异常
     */
    @ExceptionHandler(AccessDeniedException.class)
    public AjaxResult handleAccessDeniedException(AccessDeniedException e, HttpServletRequest request)
    {
        String requestURI = request.getRequestURI();
        log.error("请求地址'{}',权限校验失败'{}'", requestURI, e.getMessage());
        return ErrorEnvelope.decorate(AjaxResult.error(HttpStatus.FORBIDDEN, "没有权限，请联系管理员授权"), ErrorCode.FORBIDDEN);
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
        return ErrorEnvelope.decorate(AjaxResult.error(userSafeMessage(e.getMessage())), ErrorCode.METHOD_NOT_ALLOWED);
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
        AjaxResult result;
        if (e.getData() != null)
        {
            // 回执化冲突:除 code/msg 外把当前世界随包带回,客户端无需再拉一次。
            result = StringUtils.isNotNull(code) ? new AjaxResult(code, message, e.getData())
                    : AjaxResult.error(message, e.getData());
        }
        else
        {
            result = StringUtils.isNotNull(code) ? AjaxResult.error(code, message) : AjaxResult.error(message);
        }
        return ErrorEnvelope.decorate(result, e.getErrorCode());
    }

    /**
     * 请求路径中缺少必需的路径变量
     */
    @ExceptionHandler(MissingPathVariableException.class)
    public AjaxResult handleMissingPathVariableException(MissingPathVariableException e, HttpServletRequest request)
    {
        String requestURI = request.getRequestURI();
        log.error("请求路径中缺少必需的路径变量'{}',发生系统异常.", requestURI, e);
        return ErrorEnvelope.validation(String.format("请求路径中缺少必需的路径变量[%s]", e.getVariableName()),
                List.of(field(e.getVariableName(), "必填")));
    }

    /**
     * 请求参数类型不匹配
     */
    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public AjaxResult handleMethodArgumentTypeMismatchException(MethodArgumentTypeMismatchException e, HttpServletRequest request)
    {
        String requestURI = request.getRequestURI();
        String value = Convert.toStr(e.getValue());
        if (StringUtils.isNotEmpty(value))
        {
            value = EscapeUtil.clean(value);
        }
        log.error("请求参数类型不匹配'{}',发生系统异常.", requestURI, e);
        // 只暴露参数的简单类型名,不把 java.lang.Long 这类全限定类名直出给用户(终审 §12.3-3)
        String typeName = e.getRequiredType() == null ? "" : e.getRequiredType().getSimpleName();
        return ErrorEnvelope.validation(userSafeMessage(String.format("请求参数类型不匹配，参数[%s]要求类型为：'%s'，但输入值为：'%s'",
                e.getName(), typeName, value)), List.of(field(e.getName(), "类型不匹配")));
    }

    /**
     * 缺少必填请求参数。文案沿用原先的收敛结果(兼容),只补机器码与字段名。
     */
    @ExceptionHandler(MissingServletRequestParameterException.class)
    public AjaxResult handleMissingParameter(MissingServletRequestParameterException e, HttpServletRequest request)
    {
        log.warn("请求地址'{}',缺少必填参数'{}'", request.getRequestURI(), e.getParameterName());
        return ErrorEnvelope.validation(userSafeMessage(e.getMessage()), List.of(field(e.getParameterName(), "必填")));
    }

    /**
     * 请求体无法解析(JSON 格式错误等)。文案沿用原收敛结果,只补机器码。
     */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public AjaxResult handleNotReadable(HttpMessageNotReadableException e, HttpServletRequest request)
    {
        log.warn("请求地址'{}',请求体无法解析 type={}", request.getRequestURI(), e.getClass().getSimpleName());
        return ErrorEnvelope.validation(userSafeMessage(e.getMessage()), List.of());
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
        return unexpected(e);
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
        return unexpected(e);
    }

    /**
     * 未预期异常:文案仍走 {@link UserSafeMessage};依赖不可用(DB/Redis/OSS/第三方超时)
     * 标 UPSTREAM_UNAVAILABLE + retryable,其余按文案推断(业务短句 → BUSINESS_REJECTED,稳定兜底文案 → INTERNAL_ERROR)。
     */
    private AjaxResult unexpected(Throwable e)
    {
        UpstreamFailures.Dependency dependency = UpstreamFailures.classify(e);
        if (dependency != null)
        {
            // 依赖故障的原始消息常是被包装的类名+连接细节(UserSafeMessage 不一定认得),一律用稳定兜底文案。
            log.warn("event=upstream.unavailable dependency={} type={}", dependency, e.getClass().getSimpleName());
            return ErrorEnvelope.decorate(AjaxResult.error(GENERIC_SYSTEM_ERROR_MSG), ErrorCode.UPSTREAM_UNAVAILABLE);
        }
        return ErrorEnvelope.decorate(AjaxResult.error(userSafeMessage(e.getMessage())));
    }

    private static Map<String, String> field(String name, String message)
    {
        Map<String, String> item = new LinkedHashMap<>();
        item.put("field", name);
        item.put("message", message);
        return item;
    }

    private static List<Map<String, String>> fields(org.springframework.validation.BindingResult binding)
    {
        List<Map<String, String>> out = new ArrayList<>();
        for (FieldError error : binding.getFieldErrors())
        {
            out.add(field(error.getField(), error.getDefaultMessage()));
        }
        return out;
    }

    /**
     * 自定义验证异常
     */
    @ExceptionHandler(BindException.class)
    public AjaxResult handleBindException(BindException e)
    {
        log.error(e.getMessage(), e);
        String message = e.getAllErrors().get(0).getDefaultMessage();
        return ErrorEnvelope.validation(message, fields(e.getBindingResult()));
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
        return ErrorEnvelope.validation(message, fields(e.getBindingResult()));
    }

    /**
     * 演示模式异常
     */
    @ExceptionHandler(DemoModeException.class)
    public AjaxResult handleDemoModeException(DemoModeException e)
    {
        return ErrorEnvelope.decorate(AjaxResult.error("演示模式，不允许操作"), ErrorCode.FORBIDDEN);
    }
}
