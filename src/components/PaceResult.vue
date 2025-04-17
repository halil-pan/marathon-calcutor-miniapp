<template>
  <view class="result" v-if="pace">
    <text class="label">建议配速:</text>
    <text class="value">{{ formatTimeToHHMMSS(pace) }} 分钟/公里</text>
  </view>
</template>

<script setup>
const props = defineProps({
  pace: Number,
  formatTimeToHHMMSS: Function
});
</script>

<style>
.result {
  margin: 30px 0;
  padding: 20px;
  background-color: rgba(255,255,255,0.05);
  border-radius: 8px;
}
.label {
  display: block;
  margin-bottom: 8px;
  font-size: 24px;
}
.value {
  font-size: 28px;
  color: #ed602b;
}
</style>