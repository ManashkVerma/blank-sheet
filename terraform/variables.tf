variable "aws_region" {
  description = "AWS region where BlankSheet resources will be deployed"
  type        = string
  default     = "us-east-1"
}

variable "service_name" {
  description = "Name prefix for ECS, ECR, ALB, and Secrets Manager resources"
  type        = string
  default     = "blank-sheet"
}

variable "image_tag" {
  description = "Container image tag to deploy from ECR"
  type        = string
  default     = "latest"
}

variable "clerk_publishable_key" {
  description = "Public Clerk publishable key"
  type        = string
}

variable "desired_count" {
  description = "Desired number of ECS Fargate tasks"
  type        = number
  default     = 1
}

variable "max_capacity" {
  description = "Maximum number of ECS Fargate tasks for auto scaling"
  type        = number
  default     = 4
}
