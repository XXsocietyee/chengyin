package com.chengyinhub.common.annotation;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import com.chengyinhub.common.enums.AgeGatedFeature;

/**
 * 按年龄段把关的接口(AgeGateAspect)。成年人不受影响;未成年年龄段按 AgeGatePolicy 拒绝。
 */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
@Documented
public @interface AgeGated
{
    AgeGatedFeature value();
}
